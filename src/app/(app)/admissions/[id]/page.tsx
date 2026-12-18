import { notFound } from "next/navigation";

import { AdmissionDetail } from "@/components/admissions/admission-detail";
import { isAdmissionsEnabled } from "@/lib/admissions/config";
import { getAdmissionPack, listAdmissionFiles } from "@/lib/admissions/packs";

export default async function AdmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isAdmissionsEnabled()) {
    notFound();
  }

  const { id } = await params;
  const pack = await getAdmissionPack(id);

  if (!pack) {
    notFound();
  }

  return (
    <AdmissionDetail
      files={await listAdmissionFiles(id)}
      pack={{
        answers: pack.answers,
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
      }}
    />
  );
}
