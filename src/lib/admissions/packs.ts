// Admission packs: the School's invitation, the parent's answers and
// uploads, and the hand-over to SignuDoc for signing.
//
// The School invites a family (a signed-in user, usually the principal). The
// parent gets a private link, fills in the admission form, and submits it.
// The app then fills the admission pack with the answers, makes an envelope
// from it in the inviting user's name, and sends it: the parent signs first,
// straight from the form, then the School's signer.

import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { getDb, type DbPool } from "../db/connection.ts";
import {
  createDraftEnvelope,
  deleteDraftEnvelope,
  EnvelopeMutationError,
  replaceDraftEnvelopeFields,
  replaceDraftEnvelopeSigners,
  sendDraftEnvelope,
} from "../envelopes.ts";
import { createEmailService } from "../services/email.ts";
import {
  hashOpaqueToken,
  issueOpaqueToken,
} from "../services/opaque-tokens.ts";
import { createStorageService } from "../services/storage.ts";
import { getBranding } from "../settings.ts";
import { getEnv, type EnvSource } from "../utils/env.ts";
import { getSchoolSigner, isAdmissionsEnabled } from "./config.ts";
import { fillAdmissionPack, packSigningFields } from "./fill-pack.ts";
import {
  answerText,
  childFullName,
  isValidDate,
  referencedFileIds,
  sanitizeAnswers,
  validateAnswers,
  type AnswerErrors,
  type Answers,
  type SchoolValues,
} from "./form.ts";

export { getSchoolSigner, isAdmissionsEnabled };

export const ADMISSION_LINK_DAYS = 60;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_PACK = 30;
export const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "image/heic",
  "image/heif",
  "image/jpeg",
  "image/png",
  "image/webp",
];

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "src",
  "assets",
  "admissions",
  "klankeland-admission-pack-2027.pdf",
);

export type AdmissionStatus =
  "cancelled" | "in_progress" | "invited" | "sent_for_signing";

export type AdmissionPack = {
  answers: Answers;
  childName: string | null;
  createdBy: string | null;
  envelopeId: string | null;
  id: string;
  invitedAt: number;
  lastSavedAt: number | null;
  parentEmail: string;
  parentName: string;
  school: SchoolValues;
  status: AdmissionStatus;
  submittedAt: number | null;
  tokenExpiresAt: number;
};

export type AdmissionFile = {
  contentType: string;
  createdAt: number;
  fileName: string;
  id: string;
  sizeBytes: number;
};

export class AdmissionError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly errors?: AnswerErrors,
  ) {
    super(message);
    this.name = "AdmissionError";
  }
}

const now = () => Math.floor(Date.now() / 1000);

type PackRow = {
  answers: Answers;
  child_name: string | null;
  created_by: string | null;
  envelope_id: string | null;
  id: string;
  invited_at: string;
  last_saved_at: string | null;
  parent_email: string;
  parent_name: string;
  school_values: SchoolValues;
  status: AdmissionStatus;
  submitted_at: string | null;
  token_expires_at: string;
};

const PACK_COLUMNS = `id, created_by, status, parent_name, parent_email,
  child_name, school_values, answers, envelope_id, invited_at, last_saved_at,
  submitted_at, token_expires_at`;

function toPack(row: PackRow): AdmissionPack {
  return {
    answers: row.answers ?? {},
    childName: row.child_name,
    createdBy: row.created_by,
    envelopeId: row.envelope_id,
    id: row.id,
    invitedAt: Number(row.invited_at),
    lastSavedAt: row.last_saved_at === null ? null : Number(row.last_saved_at),
    parentEmail: row.parent_email,
    parentName: row.parent_name,
    school: row.school_values,
    status: row.status,
    submittedAt: row.submitted_at === null ? null : Number(row.submitted_at),
    tokenExpiresAt: Number(row.token_expires_at),
  };
}

function admissionLink(token: string, env: EnvSource = process.env): string {
  const appUrl = getEnv(env).appUrl;

  if (!appUrl) {
    throw new AdmissionError(
      "APP_URL is not set, so no link can be made.",
      500,
    );
  }

  return new URL(`/admission/${token}`, appUrl).toString();
}

export type InviteInput = {
  childName?: string;
  parentEmail: string;
  parentName: string;
  school: SchoolValues;
};

export function parseInviteInput(input: unknown): InviteInput {
  const source = (input ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";
  const parentName = text(source.parentName, 120);
  const parentEmail = text(source.parentEmail, 254);
  const childName = text(source.childName, 120);
  const school = (source.school ?? {}) as Record<string, unknown>;
  const className = text(school.className, 10);
  const days = text(school.days, 1);
  const startDate = text(school.startDate, 10);
  const siblings = text(school.siblings, 200);

  if (!parentName) {
    throw new AdmissionError("Enter the parent's name.", 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) {
    throw new AdmissionError(
      "Enter a valid email address for the parent.",
      400,
    );
  }

  if (className !== "standard" && className !== "small") {
    throw new AdmissionError("Choose the class.", 400);
  }

  if (days !== "2" && days !== "3" && days !== "5") {
    throw new AdmissionError("Choose the days per week.", 400);
  }

  if (!isValidDate(startDate)) {
    throw new AdmissionError("Enter the start date.", 400);
  }

  return {
    childName: childName || undefined,
    parentEmail,
    parentName,
    school: {
      className,
      days,
      siblings: siblings || undefined,
      startDate,
    },
  };
}

async function sendInvitation(
  pack: { childName: string | null; parentEmail: string; parentName: string },
  link: string,
  expiresAt: number,
) {
  const branding = await getBranding();
  const school = branding.organizationName ?? "the School";
  const child = pack.childName ? ` for ${pack.childName}` : "";
  const until = new Date(expiresAt * 1000).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Johannesburg",
    year: "numeric",
  });

  await createEmailService().send({
    subject: `Admission pack${child}: ${school}`,
    template: "admission_invitation",
    textBody: [
      `Dear ${pack.parentName}`,
      "",
      `Thank you for accepting a place at ${school}. Please fill in the admission form${child} and sign the admission pack at this private link:`,
      "",
      link,
      "",
      "The form saves as you go, so you can stop and come back to it. When you are done, the admission pack is filled in with your answers and you sign it on the same page.",
      "",
      `The link works until ${until}. Please do not share it: anyone with the link can see and change the form.`,
      "",
      "Kind regards",
      school,
    ].join("\n"),
    to: pack.parentEmail,
  });
}

/** Invites a family: makes the pack and emails the parent their link. */
export async function createAdmissionPack(
  userId: string,
  input: InviteInput,
  database: DbPool = getDb(),
): Promise<AdmissionPack> {
  const issued = issueOpaqueToken({
    expiresInSeconds: ADMISSION_LINK_DAYS * 24 * 60 * 60,
  });
  const id = randomUUID();
  const at = now();
  const prefilled: Answers = {
    p1_email: input.parentEmail,
    p1_name: input.parentName,
    ...(input.school.siblings ? { siblings: input.school.siblings } : {}),
  };

  const result = await database.query<PackRow>(
    `INSERT INTO admission_packs (id, created_by, status, token_hash,
       token_expires_at, parent_name, parent_email, child_name,
       school_values, answers, invited_at, created_at, updated_at)
     VALUES ($1, $2, 'invited', $3, $4, $5, $6, $7, $8, $9, $10, $10, $10)
     RETURNING ${PACK_COLUMNS}`,
    [
      id,
      userId,
      issued.tokenHash,
      issued.exp,
      input.parentName,
      input.parentEmail,
      input.childName ?? null,
      JSON.stringify(input.school),
      JSON.stringify(prefilled),
      at,
    ],
  );
  const pack = toPack(result.rows[0]!);

  try {
    await sendInvitation(pack, admissionLink(issued.token), issued.exp);
  } catch (error) {
    await database.query(`DELETE FROM admission_packs WHERE id = $1`, [id]);
    throw error;
  }

  return pack;
}

/** A new link for the parent: the old one stops working. */
export async function resendAdmissionInvitation(
  packId: string,
  database: DbPool = getDb(),
): Promise<void> {
  const pack = await getAdmissionPack(packId, database);

  if (!pack) {
    throw new AdmissionError("Admission pack not found.", 404);
  }

  if (pack.status === "cancelled" || pack.status === "sent_for_signing") {
    throw new AdmissionError(
      "This pack is no longer waiting for the parent's form.",
      409,
    );
  }

  const issued = issueOpaqueToken({
    expiresInSeconds: ADMISSION_LINK_DAYS * 24 * 60 * 60,
  });

  await database.query(
    `UPDATE admission_packs SET token_hash = $1, token_expires_at = $2,
       updated_at = $3 WHERE id = $4`,
    [issued.tokenHash, issued.exp, now(), packId],
  );
  await sendInvitation(pack, admissionLink(issued.token), issued.exp);
}

export async function cancelAdmissionPack(
  packId: string,
  database: DbPool = getDb(),
): Promise<void> {
  const result = await database.query(
    `UPDATE admission_packs SET status = 'cancelled', updated_at = $1
     WHERE id = $2 AND status IN ('invited', 'in_progress')`,
    [now(), packId],
  );

  if (result.rowCount !== 1) {
    throw new AdmissionError(
      "Only a pack still waiting for the parent's form can be cancelled.",
      409,
    );
  }
}

export async function listAdmissionPacks(
  database: DbPool = getDb(),
): Promise<AdmissionPack[]> {
  const result = await database.query<PackRow>(
    `SELECT ${PACK_COLUMNS} FROM admission_packs
     ORDER BY created_at DESC LIMIT 500`,
  );

  return result.rows.map(toPack);
}

export async function getAdmissionPack(
  packId: string,
  database: DbPool = getDb(),
): Promise<AdmissionPack | null> {
  const result = await database.query<PackRow>(
    `SELECT ${PACK_COLUMNS} FROM admission_packs WHERE id = $1`,
    [packId],
  );

  return result.rows[0] ? toPack(result.rows[0]) : null;
}

/** The pack a parent's link opens, while the link is good. */
export async function getAdmissionPackForToken(
  token: string,
  database: DbPool = getDb(),
): Promise<AdmissionPack | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    return null;
  }

  const result = await database.query<PackRow>(
    `SELECT ${PACK_COLUMNS} FROM admission_packs
     WHERE token_hash = $1 AND status <> 'cancelled'`,
    [hashOpaqueToken(token)],
  );
  const pack = result.rows[0] ? toPack(result.rows[0]) : null;

  if (!pack || pack.tokenExpiresAt < now()) {
    return null;
  }

  return pack;
}

async function requireOpenPack(token: string, database: DbPool) {
  const pack = await getAdmissionPackForToken(token, database);

  if (!pack) {
    throw new AdmissionError(
      "This link has expired or is no longer valid. Please ask the School for a new one.",
      404,
    );
  }

  if (pack.status === "sent_for_signing") {
    throw new AdmissionError(
      "This form has been submitted. Check your email for the link to sign the admission pack.",
      409,
    );
  }

  return pack;
}

/** Saves the parent's answers as they go. Checks formats, not completeness. */
export async function saveAdmissionAnswers(
  token: string,
  input: unknown,
  database: DbPool = getDb(),
): Promise<{ errors: AnswerErrors; savedAt: number }> {
  const pack = await requireOpenPack(token, database);
  const answers = sanitizeAnswers(input);
  const errors = validateAnswers(answers, { complete: false });
  const at = now();

  const childName = childFullName(answers).slice(0, 120);

  await database.query(
    `UPDATE admission_packs SET answers = $1, last_saved_at = $2,
       updated_at = $2,
       child_name = COALESCE(NULLIF($4, ''), child_name),
       status = CASE WHEN status = 'invited' THEN 'in_progress' ELSE status END
     WHERE id = $3 AND status IN ('invited', 'in_progress')`,
    [JSON.stringify(answers), at, pack.id, childName],
  );

  return { errors, savedAt: at };
}

const storageKey = (packId: string, fileId: string) =>
  `admissions/${packId}/${fileId}`;

export async function listAdmissionFiles(
  packId: string,
  database: DbPool = getDb(),
): Promise<AdmissionFile[]> {
  const result = await database.query<{
    content_type: string;
    created_at: string;
    file_name: string;
    id: string;
    size_bytes: number;
  }>(
    `SELECT id, file_name, content_type, size_bytes, created_at
     FROM admission_pack_files WHERE pack_id = $1 ORDER BY created_at`,
    [packId],
  );

  return result.rows.map((row) => ({
    contentType: row.content_type,
    createdAt: Number(row.created_at),
    fileName: row.file_name,
    id: row.id,
    sizeBytes: row.size_bytes,
  }));
}

function cleanFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

  return cleaned || "upload";
}

/** Keeps a file the parent uploaded. The answers then point to its id. */
export async function addAdmissionFile(
  token: string,
  file: { body: Uint8Array; contentType: string; fileName: string },
  database: DbPool = getDb(),
): Promise<AdmissionFile> {
  const pack = await requireOpenPack(token, database);
  const contentType = file.contentType.toLowerCase();

  if (!ALLOWED_FILE_TYPES.includes(contentType)) {
    throw new AdmissionError("Upload a photo (JPEG, PNG, HEIC) or a PDF.", 400);
  }

  if (file.body.byteLength === 0 || file.body.byteLength > MAX_FILE_BYTES) {
    throw new AdmissionError("Each file must be smaller than 10 MB.", 400);
  }

  const count = await database.query<{ count: string }>(
    `SELECT count(*) AS count FROM admission_pack_files WHERE pack_id = $1`,
    [pack.id],
  );

  if (Number(count.rows[0]?.count ?? 0) >= MAX_FILES_PER_PACK) {
    throw new AdmissionError(
      "That is the most files one form can hold. Remove one you no longer need.",
      400,
    );
  }

  const id = randomUUID();
  const at = now();
  const fileName = cleanFileName(file.fileName);

  await createStorageService().putObject({
    body: file.body,
    contentType,
    key: storageKey(pack.id, id),
  });
  await database.query(
    `INSERT INTO admission_pack_files (id, pack_id, storage_key, file_name,
       content_type, size_bytes, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      pack.id,
      storageKey(pack.id, id),
      fileName,
      contentType,
      file.body.byteLength,
      at,
    ],
  );

  return {
    contentType,
    createdAt: at,
    fileName,
    id,
    sizeBytes: file.body.byteLength,
  };
}

export async function deleteAdmissionFile(
  token: string,
  fileId: string,
  database: DbPool = getDb(),
): Promise<void> {
  const pack = await requireOpenPack(token, database);
  const result = await database.query<{ storage_key: string }>(
    `DELETE FROM admission_pack_files WHERE id = $1 AND pack_id = $2
     RETURNING storage_key`,
    [fileId, pack.id],
  );
  const key = result.rows[0]?.storage_key;

  if (key) {
    await createStorageService()
      .deleteObject(key)
      .catch((error: unknown) => {
        console.error(
          "Removing an admission upload from storage failed:",
          error,
        );
      });
  }
}

/** A file of a pack, for the School. */
export async function readAdmissionFile(
  packId: string,
  fileId: string,
  database: DbPool = getDb(),
) {
  const result = await database.query<{
    content_type: string;
    file_name: string;
    storage_key: string;
  }>(
    `SELECT storage_key, file_name, content_type FROM admission_pack_files
     WHERE id = $1 AND pack_id = $2`,
    [fileId, packId],
  );
  const row = result.rows[0];

  if (!row) {
    return null;
  }

  const object = await createStorageService().getObject(row.storage_key);

  return {
    body: object.body,
    contentType: row.content_type,
    fileName: row.file_name,
  };
}

/** The admission pack filled with these answers, unsigned. */
export async function renderAdmissionPack(pack: AdmissionPack) {
  const template = new Uint8Array(await fs.readFile(TEMPLATE_PATH));

  return fillAdmissionPack({
    answers: pack.answers,
    school: pack.school,
    template,
  });
}

/**
 * The parent is done: checks every answer, fills the pack, and sends it for
 * signing in the inviting user's name. Returns the parent's signing link.
 */
export async function submitAdmissionPack(
  token: string,
  request: { ipAddress: string | null; userAgent: string | null },
  database: DbPool = getDb(),
): Promise<{ signingUrl: string | null }> {
  const pack = await requireOpenPack(token, database);
  const answers = pack.answers;
  const errors = validateAnswers(answers, { complete: true });

  if (Object.keys(errors).length > 0) {
    throw new AdmissionError(
      "Some answers are missing or need a look.",
      400,
      errors,
    );
  }

  const files = await listAdmissionFiles(pack.id, database);
  const known = new Set(files.map((file) => file.id));

  for (const id of referencedFileIds(answers)) {
    if (!known.has(id)) {
      throw new AdmissionError(
        "One of your uploads is missing. Please upload it again.",
        400,
      );
    }
  }

  const schoolSigner = getSchoolSigner();

  if (!schoolSigner) {
    throw new AdmissionError(
      "The School has not set who signs for it yet. Please contact the School.",
      500,
    );
  }

  if (!pack.createdBy) {
    throw new AdmissionError(
      "The person who invited you no longer has an account. Please ask the School for a new link.",
      409,
    );
  }

  const userResult = await database.query<{ email: string; name: string }>(
    `SELECT email, name FROM "user" WHERE id = $1`,
    [pack.createdBy],
  );
  const sender = userResult.rows[0];

  if (!sender) {
    throw new AdmissionError("The inviting account could not be found.", 409);
  }

  const parentName = answerText(answers.p1_name);
  const parentEmail = answerText(answers.p1_email);

  if (parentEmail.toLowerCase() === schoolSigner.email.toLowerCase()) {
    throw new AdmissionError(
      "Your email address is the School's own. Please use your personal email address.",
      400,
      { p1_email: "Use your own email address." },
    );
  }

  // Claim the pack first, so a second click does not send it twice.
  const claimed = await database.query(
    `UPDATE admission_packs SET status = 'sent_for_signing', submitted_at = $1,
       updated_at = $1
     WHERE id = $2 AND status IN ('invited', 'in_progress')`,
    [now(), pack.id],
  );

  if (claimed.rowCount !== 1) {
    throw new AdmissionError("This form has already been submitted.", 409);
  }

  const child = childFullName(answers) || pack.childName || "child";
  let envelopeId: string | null = null;

  try {
    const filled = await renderAdmissionPack(pack);
    const draft = await createDraftEnvelope(
      pack.createdBy,
      {
        sourcePdf: {
          body: filled,
          contentType: "application/pdf",
          filename: `Admission Pack 2027 - ${child}.pdf`,
        },
        title: `Admission Pack 2027: ${child}`,
      },
      { database },
    );
    envelopeId = draft.envelope.id;

    const saved = await replaceDraftEnvelopeSigners(
      pack.createdBy,
      envelopeId,
      {
        copyRecipients: [],
        signers: [
          { email: parentEmail, name: parentName, signOrder: 1 },
          { email: schoolSigner.email, name: schoolSigner.name, signOrder: 2 },
        ],
      },
      database,
    );
    const idOf = (email: string) =>
      saved.signers.find(
        (signer) => signer.email.toLowerCase() === email.toLowerCase(),
      )?.id;
    const parentId = idOf(parentEmail);
    const schoolId = idOf(schoolSigner.email);

    if (!parentId || !schoolId) {
      throw new Error("The pack's signers could not be read back.");
    }

    const placements = packSigningFields();

    await replaceDraftEnvelopeFields(
      pack.createdBy,
      envelopeId,
      {
        fields: [
          ...placements.parent.map((field) => ({
            ...field,
            signerId: parentId,
          })),
          ...placements.school.map((field) => ({
            ...field,
            required: field.type !== "text",
            signerId: schoolId,
          })),
        ],
      },
      database,
    );

    let signingUrl: string | null = null;

    await sendDraftEnvelope(
      pack.createdBy,
      envelopeId,
      {
        expiresInDays: 30,
        ipAddress: request.ipAddress,
        senderEmail: sender.email,
        senderName: sender.name || sender.email,
        userAgent: request.userAgent,
      },
      {
        database,
        onSignerLinks: (links) => {
          signingUrl = links.get(parentId) ?? null;
        },
      },
    );

    await database.query(
      `UPDATE admission_packs SET envelope_id = $1, updated_at = $2 WHERE id = $3`,
      [envelopeId, now(), pack.id],
    );

    return { signingUrl };
  } catch (error) {
    // Nothing went out: back to the form, and no half-made draft left over.
    await database.query(
      `UPDATE admission_packs SET status = 'in_progress', submitted_at = NULL,
         updated_at = $1 WHERE id = $2`,
      [now(), pack.id],
    );

    if (envelopeId) {
      await deleteDraftEnvelope(pack.createdBy, envelopeId, { database }).catch(
        () => undefined,
      );
    }

    if (error instanceof EnvelopeMutationError) {
      throw new AdmissionError(error.message, error.statusCode);
    }

    throw error;
  }
}
