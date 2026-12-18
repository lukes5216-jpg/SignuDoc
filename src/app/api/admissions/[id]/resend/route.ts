import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  requireAdmissionsStaff,
} from "@/lib/admissions/route-helpers";
import { resendAdmissionInvitation } from "@/lib/admissions/packs";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";

type Context = { params: Promise<{ id: string }> };

// Emails the parent a new link. The old one stops working.
export async function POST(request: Request, context: Context) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  const { id } = await context.params;
  const limited = await applyRateLimit({
    category: "admissions_resend",
    key: buildRateLimitKey(["admissions-resend", id]),
    limit: 5,
    request,
    userId: session.user.id,
    windowMs: 60 * 60 * 1000,
  });

  if (limited) {
    return limited;
  }

  try {
    await resendAdmissionInvitation(id);

    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_resend_failure");
  }
}
