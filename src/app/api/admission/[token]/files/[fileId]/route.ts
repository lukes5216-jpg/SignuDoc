import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  notFound,
} from "@/lib/admissions/route-helpers";
import {
  deleteAdmissionFile,
  isAdmissionsEnabled,
} from "@/lib/admissions/packs";

type Context = { params: Promise<{ fileId: string; token: string }> };

// Removes a file the parent uploaded.
export async function DELETE(request: Request, context: Context) {
  if (!isAdmissionsEnabled()) {
    return notFound();
  }

  try {
    const { fileId, token } = await context.params;
    await deleteAdmissionFile(token, fileId);

    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return admissionErrorResponse(
      error,
      request,
      "admission_file_delete_failure",
    );
  }
}
