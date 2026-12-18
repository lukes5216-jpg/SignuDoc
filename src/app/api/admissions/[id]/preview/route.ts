import { NextResponse } from "next/server";

import {
  admissionErrorResponse,
  requireAdmissionsStaff,
} from "@/lib/admissions/route-helpers";
import { getAdmissionPack, renderAdmissionPack } from "@/lib/admissions/packs";
import { buildContentDisposition } from "@/lib/services/storage";

type Context = { params: Promise<{ id: string }> };

// The admission pack filled with the parent's answers so far, unsigned.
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

    const pdf = await renderAdmissionPack(pack);

    return new Response(Buffer.from(pdf), {
      headers: {
        "cache-control": "private, no-store",
        "content-disposition": buildContentDisposition(
          "Admission pack (preview).pdf",
          "inline",
        ),
        "content-type": "application/pdf",
      },
    });
  } catch (error) {
    return admissionErrorResponse(error, request, "admissions_preview_failure");
  }
}
