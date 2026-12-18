import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  notFound,
} from "@/lib/admissions/route-helpers";
import {
  isAdmissionsEnabled,
  saveAdmissionAnswers,
} from "@/lib/admissions/packs";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import { getClientIpAddress } from "@/lib/security/request";

type Context = { params: Promise<{ token: string }> };

const MAX_BODY_BYTES = 200_000;

// Saves the parent's answers as they go.
export async function PUT(request: Request, context: Context) {
  if (!isAdmissionsEnabled()) {
    return notFound();
  }

  const { token } = await context.params;
  const limited = await applyRateLimit({
    category: "admission_save",
    key: buildRateLimitKey([
      "admission-save",
      getClientIpAddress(request.headers) ?? "unknown",
    ]),
    limit: 600,
    request,
    windowMs: 60 * 60 * 1000,
  });

  if (limited) {
    return limited;
  }

  try {
    const text = await request.text();

    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "That is more than the form can hold." },
        { status: 413 },
      );
    }

    const body = JSON.parse(text) as { answers?: unknown };
    const result = await saveAdmissionAnswers(token, body.answers);

    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    return admissionErrorResponse(error, request, "admission_save_failure");
  }
}
