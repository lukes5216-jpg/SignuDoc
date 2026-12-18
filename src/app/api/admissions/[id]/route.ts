import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  noStore,
  requireAdmissionsStaff,
} from "@/lib/admissions/route-helpers";
import {
  cancelAdmissionPack,
  getAdmissionPack,
  listAdmissionFiles,
} from "@/lib/admissions/packs";

type Context = { params: Promise<{ id: string }> };

// One pack, with the parent's answers and uploads.
export async function GET(request: Request, context: Context) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  try {
    const { id } = await context.params;
    const pack = await getAdmissionPack(id);

    if (!pack) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }

    return NextResponse.json(
      { files: await listAdmissionFiles(id), pack },
      { headers: noStore },
    );
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_read_failure");
  }
}

// Cancels a pack the parent has not submitted: its link stops working.
export async function DELETE(request: Request, context: Context) {
  const session = await requireAdmissionsStaff(request);

  if (session instanceof Response) {
    return session;
  }

  try {
    const { id } = await context.params;
    await cancelAdmissionPack(id);

    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_cancel_failure");
  }
}
