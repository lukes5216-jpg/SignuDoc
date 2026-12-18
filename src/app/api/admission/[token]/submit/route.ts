import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  notFound,
} from "@/lib/admissions/route-helpers";
import {
  isAdmissionsEnabled,
  submitAdmissionPack,
} from "@/lib/admissions/packs";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import {
  getClientIpAddress,
  getRequestUserAgent,
} from "@/lib/security/request";

type Context = { params: Promise<{ token: string }> };

// The parent is done: fill the pack and send it for signing.
export async function POST(request: Request, context: Context) {
  if (!isAdmissionsEnabled()) {
    return notFound();
  }

  const { token } = await context.params;
  const ipAddress = getClientIpAddress(request.headers);
  const limited = await applyRateLimit({
    category: "admission_submit",
    key: buildRateLimitKey(["admission-submit", ipAddress ?? "unknown"]),
    limit: 20,
    request,
    windowMs: 60 * 60 * 1000,
  });

  if (limited) {
    return limited;
  }

  try {
    const result = await submitAdmissionPack(token, {
      ipAddress,
      userAgent: getRequestUserAgent(request.headers),
    });

    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    return admissionErrorResponse(error, request, "admission_submit_failure");
  }
}
