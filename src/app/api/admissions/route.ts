import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  requireAdmissionsStaff,
} from "@/lib/admissions/route-helpers";
import {
  createAdmissionPack,
  listAdmissionPacks,
  parseInviteInput,
} from "@/lib/admissions/packs";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";

// The School's admission packs: GET lists them, POST invites a family.
export async function GET(request: Request) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  try {
    const packs = await listAdmissionPacks();

    return NextResponse.json(
      {
        packs: packs.map((pack) => ({ ...pack, answers: undefined })),
      },
      { headers: noStore },
    );
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_list_failure");
  }
}

export async function POST(request: Request) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  const limited = await applyRateLimit({
    category: "admissions_invite",
    key: buildRateLimitKey(["admissions-invite", session.user.id]),
    limit: 60,
    request,
    userId: session.user.id,
    windowMs: 60 * 60 * 1000,
  });

  if (limited) {
    return limited;
  }

  try {
    const input = parseInviteInput(await request.json().catch(() => null));
    const pack = await createAdmissionPack(session.user.id, input);

    return NextResponse.json(
      { pack: { ...pack, answers: undefined } },
      { headers: noStore, status: 201 },
    );
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_invite_failure");
  }
}
