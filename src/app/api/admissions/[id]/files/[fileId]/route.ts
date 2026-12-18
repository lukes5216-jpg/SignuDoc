import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  requireAdmissionsStaff,
} from "@/lib/admissions/route-helpers";
import { readAdmissionFile } from "@/lib/admissions/packs";
import { buildContentDisposition } from "@/lib/services/storage";

type Context = { params: Promise<{ fileId: string; id: string }> };

// A file the parent uploaded, for the School.
export async function GET(request: Request, context: Context) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  try {
    const { fileId, id } = await context.params;
    const file = await readAdmissionFile(id, fileId);

    if (!file) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }

    return new Response(Buffer.from(file.body), {
      headers: {
        "cache-control": "private, no-store",
        "content-disposition": buildContentDisposition(file.fileName),
        "content-type": file.contentType,
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_file_failure");
  }
}
