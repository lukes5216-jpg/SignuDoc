import { notFound } from "next/navigation";

import { AdmissionsShell } from "@/components/admissions/admissions-shell";
import { isAdmissionsEnabled } from "@/lib/admissions/config";
import { listAdmissionPacks } from "@/lib/admissions/packs";

export default async function AdmissionsPage() {
  if (!isAdmissionsEnabled()) {
    notFound();
  }

  let packs: Awaited<ReturnType<typeof listAdmissionPacks>>;

  try {
    packs = await listAdmissionPacks();
  } catch {
    return <AdmissionsShell loadError packs={[]} />;
  }

  return (
    <AdmissionsShell
      packs={packs.map((pack) => ({
        childName: pack.childName,
        envelopeId: pack.envelopeId,
        id: pack.id,
        invitedAt: pack.invitedAt,
        lastSavedAt: pack.lastSavedAt,
        parentEmail: pack.parentEmail,
        parentName: pack.parentName,
        school: pack.school,
        status: pack.status,
        submittedAt: pack.submittedAt,
        tokenExpiresAt: pack.tokenExpiresAt,
      }))}
    />
  );
}
