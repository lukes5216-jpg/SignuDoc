import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  notFound,
} from "@/lib/admissions/route-helpers";
import {
  addAdmissionFile,
  isAdmissionsEnabled,
  MAX_FILE_BYTES,
} from "@/lib/admissions/packs";
import {
  applyRateLimit,
  buildRateLimitKey,
} from "@/lib/security/route-controls";
import { getClientIpAddress } from "@/lib/security/request";

type Context = { params: Promise<{ token: string }> };

// A file the parent uploads: a court order, immunisation pages, an ID copy.
export async function POST(request: Request, context: Context) {
  if (!isAdmissionsEnabled()) {
    return notFound();
  }

  const { token } = await context.params;
  const limited = await applyRateLimit({
    category: "admission_upload",
    key: buildRateLimitKey([
      "admission-upload",
      getClientIpAddress(request.headers) ?? "unknown",
    ]),
    limit: 60,
    request,
    windowMs: 60 * 60 * 1000,
  });

  if (limited) {
    return limited;
  }

  const length = Number(request.headers.get("content-length") ?? 0);

  if (length > MAX_FILE_BYTES + 64 * 1024) {
    return NextResponse.json(
      { error: "Each file must be smaller than 10 MB." },
      { status: 413 },
    );
  }

  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a file." }, { status: 400 });
    }

    const saved = await addAdmissionFile(token, {
      body: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type || "application/octet-stream",
      fileName: file.name,
    });

    return NextResponse.json(
      { file: saved },
      { headers: noStore, status: 201 },
    );
  } catch (error) {
    return admissionErrorResponse(error, request, "admission_upload_failure");
  }
}
