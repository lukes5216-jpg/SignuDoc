// Whether this install has the admission form, and who signs for the School.

import { type EnvSource } from "../utils/env.ts";

/** The admission form is only on installs that turn it on. */
export function isAdmissionsEnabled(env: EnvSource = process.env): boolean {
  return env.ADMISSIONS_ENABLED === "true";
}

/** Who signs for the School, after the parent. */
export function getSchoolSigner(env: EnvSource = process.env) {
  const email = env.ADMISSIONS_SCHOOL_SIGNER_EMAIL?.trim();
  const name = env.ADMISSIONS_SCHOOL_SIGNER_NAME?.trim() || "Francis Symington";

  return email ? { email, name } : null;
}
