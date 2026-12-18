import { notFound } from "next/navigation";

import { AdmissionForm } from "@/components/admissions/admission-form";
import { AdmissionMessage } from "@/components/admissions/admission-message";
import { isAdmissionsEnabled } from "@/lib/admissions/config";
import {
  getAdmissionPackForToken,
  listAdmissionFiles,
} from "@/lib/admissions/packs";

export default async function AdmissionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!isAdmissionsEnabled()) {
    notFound();
  }

  const { token } = await params;
  const pack = await getAdmissionPackForToken(token);

  if (!pack) {
    return (
      <AdmissionMessage
        title="This link no longer works"
        text="It may have expired, or the School may have sent you a newer link. Please ask the School for a new one."
      />
    );
  }

  if (pack.status === "sent_for_signing") {
    return (
      <AdmissionMessage
        title="Your form has been submitted"
        text="The admission pack was emailed to you to sign. If you have not signed it yet, open that email and follow its link."
      />
    );
  }

  const files = await listAdmissionFiles(pack.id);

  return (
    <AdmissionForm
      files={files.map((file) => ({ fileName: file.fileName, id: file.id }))}
      initialAnswers={pack.answers}
      school={pack.school}
      token={token}
    />
  );
}
