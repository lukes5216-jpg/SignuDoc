// Shared bits of the admission routes.

import { NextResponse } from "next/server";

import { requireVerifiedSenderSession } from "../auth/route-session.ts";
import { logRouteError } from "../security/logging.ts";
import { AdmissionError, isAdmissionsEnabled } from "./packs.ts";

export const notFound = () =>
  NextResponse.json({ error: "Not found." }, { status: 404 });

/** A signed-in person of the School, or the answer to give instead. */
export async function requireAdmissionsStaff(request: Request) {
  if (!isAdmissionsEnabled()) {
    return notFound();
  }

  return requireVerifiedSenderSession(request);
}

export function admissionErrorResponse(
  error: unknown,
  request: Request,
  category: string,
) {
  if (error instanceof AdmissionError) {
    return NextResponse.json(
      { error: error.message, errors: error.errors },
      { status: error.statusCode },
    );
  }

  logRouteError(error, {
    category,
    message: "An admission request failed.",
    path: new URL(request.url).pathname,
  });

  return NextResponse.json(
    { error: "Something went wrong. Please try again." },
    { status: 500 },
  );
}

export const noStore = { "cache-control": "private, no-store" };
