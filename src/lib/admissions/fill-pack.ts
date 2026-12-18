// Fills the Klankeland admission pack with a parent's answers, and says
// where the signatures, initials and dates go for SignuDoc.

import { PDFDocument, rgb, type PDFPage } from "pdf-lib";

import { embedTextFaces, type TextFace } from "../services/pdf-fonts.ts";
import {
  answerText,
  childFullName,
  classLabels,
  dayLabels,
  filesOf,
  formatDate,
  hasParent2,
  isNone,
  rowsOf,
  warrantyStatement,
  type Answers,
  type SchoolValues,
} from "./form.ts";
import {
  application,
  clauseInitials,
  collection,
  enrolment,
  footerInitialPages,
  footerInitials,
  indemnity,
  medical,
  PACK_PAGE_COUNT,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  privacy,
  signatureRow,
  signatureTables,
  type Box,
} from "./pack-layout.ts";

const INK = rgb(0.06, 0.16, 0.42);
const WHITE = rgb(1, 1, 1);
const PADDING = 4;
const MAX_SIZE = 9;
const MIN_SINGLE_LINE_SIZE = 7;
const MIN_SIZE = 5.5;

export class PackTemplateError extends Error {}

type Drawer = {
  face: TextFace;
  pages: PDFPage[];
};

function page(drawer: Drawer, pageNumber: number): PDFPage {
  const found = drawer.pages[pageNumber - 1];

  if (!found) {
    throw new PackTemplateError(
      `The template has no page ${String(pageNumber)}.`,
    );
  }

  return found;
}

function wrap(face: TextFace, text: string, size: number, width: number) {
  const lines: string[] = [];

  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";

    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;

      if (face.widthOfTextAtSize(candidate, size) <= width || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }

    lines.push(line);
  }

  return lines;
}

/**
 * Writes text into a box: on one line if it fits at a readable size, else
 * wrapped over as many lines as the box holds, as small as needed down to
 * MIN_SIZE. What still does not fit is cut off with an ellipsis.
 */
function drawInBox(
  drawer: Drawer,
  pageNumber: number,
  box: Box,
  value: string,
  {
    maxSize = MAX_SIZE,
    valign = "middle",
  }: { maxSize?: number; valign?: "bottom" | "middle" } = {},
) {
  const text = value.trim().replace(/[ \t]+/g, " ");

  if (!text) {
    return;
  }

  const target = page(drawer, pageNumber);
  const [x0, top, x1, bottom] = box;
  const width = x1 - x0 - PADDING * 2;
  const height = bottom - top - 2;
  const { face } = drawer;

  for (let size = maxSize; size >= MIN_SINGLE_LINE_SIZE; size -= 0.5) {
    if (!text.includes("\n") && face.widthOfTextAtSize(text, size) <= width) {
      const baseline =
        valign === "bottom" ? bottom - 2.5 : (top + bottom) / 2 + size * 0.34;

      face.drawText(target, text, {
        color: INK,
        size,
        x: x0 + PADDING,
        y: PAGE_HEIGHT - baseline,
      });
      return;
    }
  }

  for (let size = Math.min(maxSize, 8); size >= MIN_SIZE; size -= 0.5) {
    const lineHeight = size * 1.12;
    let lines = wrap(face, text, size, width);
    const fits = lines.length * lineHeight <= height;

    if (!fits && size > MIN_SIZE) {
      continue;
    }

    const maxLines = Math.max(1, Math.floor(height / lineHeight));

    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines[maxLines - 1]!;

      while (
        last.length > 1 &&
        face.widthOfTextAtSize(`${last}...`, size) > width
      ) {
        last = last.slice(0, -1);
      }

      lines[maxLines - 1] = `${last.trimEnd()}...`;
    }

    const blockHeight = lines.length * lineHeight;
    let baseline = (top + bottom) / 2 - blockHeight / 2 + size * 0.9;

    for (const line of lines) {
      face.drawText(target, line, {
        color: INK,
        size,
        x: x0 + PADDING,
        y: PAGE_HEIGHT - baseline,
      });
      baseline += lineHeight;
    }

    return;
  }
}

/** Ticks a ☐ with an X. */
function drawTick(drawer: Drawer, pageNumber: number, box: Box) {
  const target = page(drawer, pageNumber);
  const [x0, top] = box;
  // The square of the ☐ glyph, measured on the template: 7.2 points wide,
  // 1.2 in from the left of its character box and 0.4 down from its top.
  const left = x0 + 1.2;
  const right = x0 + 8.4;
  const squareTop = top + 0.4;
  const squareBottom = top + 8.1;
  const inset = 1.3;
  const thickness = 1.1;

  target.drawLine({
    color: INK,
    end: { x: right - inset, y: PAGE_HEIGHT - squareBottom + inset },
    start: { x: left + inset, y: PAGE_HEIGHT - squareTop - inset },
    thickness,
  });
  target.drawLine({
    color: INK,
    end: { x: right - inset, y: PAGE_HEIGHT - squareTop - inset },
    start: { x: left + inset, y: PAGE_HEIGHT - squareBottom + inset },
    thickness,
  });
}

/** Covers a box's inside in white, keeping its border. */
function blankOut(drawer: Drawer, pageNumber: number, box: Box) {
  const [x0, top, x1, bottom] = box;

  page(drawer, pageNumber).drawRectangle({
    color: WHITE,
    height: bottom - top - 2,
    width: x1 - x0 - 2,
    x: x0 + 1,
    y: PAGE_HEIGHT - bottom + 1,
  });
}

function rowBox(
  columns: Record<string, [number, number]>,
  key: string,
  row: [number, number],
): Box {
  const [x0, x1] = columns[key]!;

  return [x0, row[0], x1, row[1]];
}

const yesNoLabel = (value: string) =>
  value === "yes" ? "Yes" : value === "no" ? "No" : "";

function parentLine(answers: Answers, prefix: "p1" | "p2") {
  const name = answerText(answers[`${prefix}_name`]);
  const id = answerText(answers[`${prefix}_id`]);

  return [name, id ? `ID ${id}` : ""].filter(Boolean).join(", ");
}

function parentCapacity(answers: Answers, prefix: "p1" | "p2") {
  const name = answerText(answers[`${prefix}_name`]);
  const relationship = answerText(answers[`${prefix}_relationship`]);

  return relationship ? `${name} (${relationship})` : name;
}

/** Every piece of text the pack will show, for choosing the fonts. */
function allText(answers: Answers): string[] {
  return [
    JSON.stringify(answers),
    warrantyStatement(answers),
    "Not applicable. ID copy attached ... 0123456789",
  ];
}

/** The template with the answers filled in. */
export async function fillAdmissionPack(input: {
  answers: Answers;
  school: SchoolValues;
  template: Uint8Array;
}): Promise<Uint8Array> {
  const { answers, school } = input;
  const pdf = await PDFDocument.load(input.template);
  const pages = pdf.getPages();

  if (pages.length !== PACK_PAGE_COUNT) {
    throw new PackTemplateError(
      `The admission pack template should have ${String(PACK_PAGE_COUNT)} pages, not ${String(pages.length)}.`,
    );
  }

  // With the certificate's baseline: all of printable ASCII and Latin-1,
  // so fixed words such as Yes and No can always be drawn.
  const faces = await embedTextFaces(pdf, allText(answers), {
    certificate: true,
  });
  const drawer: Drawer = { face: faces.regular, pages };
  const text = (pageNumber: number, box: Box, value: string) =>
    drawInBox(drawer, pageNumber, box, value);
  const answer = (key: string) => answerText(answers[key]);
  const withParent2 = hasParent2(answers);
  const childName = childFullName(answers);
  const childDob = formatDate(answer("child_dob"));
  const hours = answer("hours");

  // 01 Application Form, page 1: the child.
  const child = application.child;
  text(1, child.surname, answer("child_surname"));
  text(1, child.full_names, answer("child_full_names"));
  text(1, child.preferred_name, answer("child_preferred_name"));
  text(1, child.dob, childDob);
  text(1, child.id, answer("child_id"));
  text(1, child.sex, answer("child_sex"));
  text(1, child.home_language, answer("child_home_language"));
  text(1, child.other_languages, answer("child_other_languages"));
  text(1, child.current_school, answer("child_current_school"));
  text(1, child.start_date, formatDate(school.startDate));
  text(1, child.siblings, answer("siblings"));
  drawTick(drawer, 1, application.classTicks[school.className]);
  drawTick(drawer, 1, application.dayTicks[school.days]);

  if (hours === "1230" || hours === "1400") {
    drawTick(drawer, 1, application.hourTicks[hours]);
  }

  // Pages 1 and 2: the parents, side by side.
  const parentValue = (prefix: "p1" | "p2", key: string) => {
    const value = answer(`${prefix}_${key}`);

    return key === "lives_with" ? yesNoLabel(value) : value;
  };

  for (const prefix of ["p1", "p2"] as const) {
    const column = application.parentColumns[prefix];

    if (prefix === "p2" && !withParent2) {
      text(
        1,
        [
          column.x0,
          application.parentRowsPage1.name![0],
          column.x1,
          application.parentRowsPage1.name![1],
        ],
        "Not applicable",
      );
      continue;
    }

    for (const [key, [top, bottom]] of Object.entries(
      application.parentRowsPage1,
    )) {
      text(1, [column.x0, top, column.x1, bottom], parentValue(prefix, key));
    }

    for (const [key, [top, bottom]] of Object.entries(
      application.parentRowsPage2,
    )) {
      text(2, [column.x0, top, column.x1, bottom], parentValue(prefix, key));
    }
  }

  // Page 2: family, health summary, account, general.
  const marital = application.maritalTicks[answer("marital_status")];

  if (marital) {
    drawTick(drawer, 2, marital);
  }

  if (answer("marital_status") === "Other") {
    drawInBox(
      drawer,
      2,
      application.maritalOther,
      answer("marital_status_other"),
      {
        maxSize: 8,
        valign: "bottom",
      },
    );
  }

  const tickYesNo = (
    pageNumber: number,
    ticks: { no: Box; yes: Box },
    value: string,
  ) => {
    if (value === "yes" || value === "no") {
      drawTick(drawer, pageNumber, ticks[value]);
    }
  };

  tickYesNo(2, application.courtOrderTicks, answer("court_order"));
  tickYesNo(2, application.noContactTicks, answer("no_contact_order"));
  tickYesNo(2, application.specialNeedsTicks, answer("special_needs"));

  if (answer("special_needs") === "yes") {
    text(2, application.specialNeedsDetails, answer("special_needs_details"));
  }

  const holder = answer("account_holder") === "p2" && withParent2 ? "p2" : "p1";
  text(2, application.account.name, answer(`${holder}_name`));
  text(2, application.account.id, answer(`${holder}_id`));
  text(2, application.account.email, answer("account_email"));
  text(2, application.account.cell, answer(`${holder}_cell`));
  text(2, application.general.heard_about, answer("heard_about"));
  text(2, application.general.anything_else, answer("anything_else"));

  // Page 3: the application's consent is consent 1 of the Privacy Notice.
  if (answer("consent_1") === "yes") {
    drawTick(drawer, 3, application.consentTick);
  }

  // 02 Enrolment and Fee Agreement, page 4: the parties.
  text(4, enrolment.parent1, parentLine(answers, "p1"));
  text(
    4,
    enrolment.parent2,
    withParent2 ? parentLine(answers, "p2") : "Not applicable",
  );
  text(
    4,
    enrolment.child,
    [childName, childDob ? `born ${childDob}` : ""].filter(Boolean).join(", "),
  );
  drawTick(drawer, 4, enrolment.classTicks[school.className]);
  drawTick(drawer, 4, enrolment.dayTicks[school.days]);

  if (hours === "1230" || hours === "1400") {
    drawTick(drawer, 4, enrolment.hourTicks[hours]);
  }

  const payment = answer("payment_option");

  if (payment === "monthly" || payment === "quarterly") {
    drawTick(drawer, 4, enrolment.paymentTicks[payment]);
  }

  text(4, enrolment.start_date, formatDate(school.startDate));
  text(4, enrolment.account_holder, answer(`${holder}_name`));

  // 03 Medical Information, page 11.
  text(11, medical.child, childName);
  text(11, medical.dob, childDob);

  for (const key of [
    "medical_aid",
    "medical_aid_number",
    "medical_aid_main_member",
    "doctor",
    "allergies",
    "conditions",
    "medicine",
    "development",
    "diet",
    "health_other",
  ] as const) {
    text(11, medical[key], answer(key));
  }

  if (!isNone(answers.allergies)) {
    text(11, medical.allergy_action, answer("allergy_action"));
  }

  tickYesNo(11, medical.epipenTicks, answer("epipen"));
  tickYesNo(11, medical.immunisedTicks, answer("immunised"));

  rowsOf(answers.emergency_contacts)
    .slice(0, medical.emergencyContactRows.length)
    .forEach((row, index) => {
      for (const key of Object.keys(medical.emergencyContactColumns)) {
        text(
          11,
          rowBox(
            medical.emergencyContactColumns,
            key,
            medical.emergencyContactRows[index]!,
          ),
          row[key] ?? "",
        );
      }
    });

  // Page 12: emergency medicine.
  const epipen = answer("epipen") === "yes";

  if (epipen) {
    rowsOf(answers.emergency_medicine)
      .slice(0, medical.medicineRows.length)
      .forEach((row, index) => {
        for (const key of Object.keys(medical.medicineColumns)) {
          text(
            12,
            rowBox(medical.medicineColumns, key, medical.medicineRows[index]!),
            row[key] ?? "",
          );
        }
      });
  }

  if (answer("epipen")) {
    drawTick(
      drawer,
      12,
      epipen ? medical.applicableTicks.yes : medical.applicableTicks.no,
    );
  }

  // 04 Privacy Notice and Consent, page 16.
  drawInBox(drawer, 16, privacy.child, childName, { valign: "bottom" });
  privacy.consentRows.forEach((top, index) => {
    const value = answer(`consent_${String(index + 1)}`);

    if (value === "yes" || value === "no") {
      drawTick(drawer, 16, [
        value === "yes" ? privacy.consentYesX : privacy.consentNoX,
        top,
        (value === "yes" ? privacy.consentYesX : privacy.consentNoX) + 9.4,
        top + 10.5,
      ]);
    }
  });

  // 05 Collection Authorisation, page 17.
  drawInBox(drawer, 17, collection.child, childName, { valign: "bottom" });
  rowsOf(answers.collectors)
    .slice(0, collection.collectorRows.length)
    .forEach((row, index) => {
      const rowBounds = collection.collectorRows[index]!;

      for (const key of ["name", "id", "relationship", "cell"]) {
        text(
          17,
          rowBox(collection.collectorColumns, key, rowBounds),
          row[key] ?? "",
        );
      }

      text(
        17,
        rowBox(collection.collectorColumns, "id_copy", rowBounds),
        row.id_copy ? "Yes" : "No",
      );
    });

  if (answer("no_contact_order") === "yes") {
    rowsOf(answers.not_collect)
      .slice(0, collection.notCollectRows.length)
      .forEach((row, index) => {
        for (const key of ["name", "order"]) {
          text(
            17,
            rowBox(
              collection.notCollectColumns,
              key,
              collection.notCollectRows[index]!,
            ),
            row[key] ?? "",
          );
        }
      });
  }

  // 07 Parent Indemnity, page 18.
  text(
    18,
    indemnity.child,
    [childName, childDob ? `born ${childDob}` : ""].filter(Boolean).join(", "),
  );
  text(18, indemnity.parent1, parentLine(answers, "p1"));
  text(
    18,
    indemnity.parent2,
    withParent2 ? parentLine(answers, "p2") : "Not applicable",
  );

  // Every signature table: Parent 1's name and place; in Parent 2's row,
  // the signing parent's warranty.
  const place = answer("sign_place");
  const warranty = withParent2
    ? `Signed by Parent or guardian 1 on behalf of ${answer("p2_name") || "Parent or guardian 2"}. Parent or guardian 1 warrants that they are authorised to sign for Parent or guardian 2, who is bound as if they had signed.`
    : "Not applicable. Parent or guardian 1 warrants that they are the only parent or guardian whose signature is needed and hold full parental responsibilities and rights.";

  for (const table of signatureTables) {
    const parent1 = signatureRow(table.parent1);
    const parent2 = signatureRow(table.parent2);

    drawInBox(
      drawer,
      table.parent1.page,
      parent1.name,
      parentCapacity(answers, "p1"),
      {
        maxSize: 8,
        valign: "bottom",
      },
    );
    text(table.parent1.page, parent1.place, place);

    if (withParent2) {
      drawInBox(
        drawer,
        table.parent2.page,
        parent2.name,
        parentCapacity(answers, "p2"),
        {
          maxSize: 8,
          valign: "bottom",
        },
      );
    }

    blankOut(drawer, table.parent2.page, parent2.span);
    drawInBox(drawer, table.parent2.page, parent2.span, warranty, {
      maxSize: 7,
    });
  }

  return pdf.save();
}

export type PackField = {
  height: number;
  label?: string;
  page: number;
  type: "date" | "initials" | "signature" | "text";
  width: number;
  x: number;
  y: number;
};

function toField(
  type: PackField["type"],
  pageNumber: number,
  box: Box,
  inset = 2,
  label?: string,
): PackField {
  const [x0, top, x1, bottom] = box;

  return {
    height: (bottom - top - inset * 2) / PAGE_HEIGHT,
    ...(label ? { label } : {}),
    page: pageNumber,
    type,
    width: (x1 - x0 - inset * 2) / PAGE_WIDTH,
    x: (x0 + inset) / PAGE_WIDTH,
    y: (top + inset) / PAGE_HEIGHT,
  };
}

/** An initials field over an underscore blank, a little taller than the line. */
function initialsOver(pageNumber: number, box: Box): PackField {
  const [x0, top, x1, bottom] = box;

  return toField(
    "initials",
    pageNumber,
    [x0 - 2, top - 11, x1 + 2, bottom + 2],
    0,
  );
}

/** Where the signing parent and the School sign, initial and date. */
export function packSigningFields(): {
  parent: PackField[];
  school: PackField[];
} {
  const parent: PackField[] = [];
  const school: PackField[] = [];

  for (const table of signatureTables) {
    const row = signatureRow(table.parent1);
    parent.push(toField("signature", table.parent1.page, row.signature));
    parent.push(toField("date", table.parent1.page, row.date, 6));

    if (table.school) {
      const schoolRow = signatureRow(table.school);
      school.push(toField("signature", table.school.page, schoolRow.signature));
      school.push(toField("date", table.school.page, schoolRow.date, 8));
      school.push(
        toField("text", table.school.page, schoolRow.place, 8, "Place"),
      );
    }
  }

  for (const pageNumber of footerInitialPages) {
    parent.push(initialsOver(pageNumber, footerInitials.parent1));
    school.push(initialsOver(pageNumber, footerInitials.school));
  }

  for (const clause of clauseInitials) {
    parent.push(initialsOver(clause.page, clause.box));
  }

  return { parent, school };
}

/** The upload ids a pack's answers point to, for the office's list. */
export function uploadSummary(answers: Answers) {
  return {
    actionPlan: filesOf(answers.action_plan_files),
    courtOrder: filesOf(answers.court_order_files),
    idCopies: rowsOf(answers.collectors)
      .map((row) => row.id_copy)
      .filter((id): id is string => Boolean(id)),
    immunisation: filesOf(answers.immunisation_files),
  };
}

export { classLabels, dayLabels };
