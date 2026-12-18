"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  formatTimestamp,
  statusLabels,
} from "@/components/admissions/admission-labels";
import type { AdmissionListItem } from "@/components/admissions/admissions-shell";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import {
  admissionSections,
  answerText,
  classLabels,
  dayLabels,
  filesOf,
  formatDate,
  isVisible,
  optionsOf,
  rowsOf,
  type Answers,
  type Question,
} from "@/lib/admissions/form";
import type { AdmissionFile } from "@/lib/admissions/packs";

type Props = {
  files: AdmissionFile[];
  pack: AdmissionListItem & { answers: Answers };
};

export function AdmissionDetail({ files, pack }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"cancel" | "resend" | null>(null);
  const fileName = new Map(files.map((file) => [file.id, file.fileName]));
  const status = statusLabels[pack.status];
  const open = pack.status === "invited" || pack.status === "in_progress";

  async function act(kind: "cancel" | "resend") {
    if (
      kind === "cancel" &&
      !window.confirm("Cancel this pack? The parent's link stops working.")
    ) {
      return;
    }

    setBusy(kind);
    setMessage(null);

    try {
      const response = await fetch(
        kind === "cancel"
          ? `/api/admissions/${pack.id}`
          : `/api/admissions/${pack.id}/resend`,
        { method: kind === "cancel" ? "DELETE" : "POST" },
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setMessage(payload?.error ?? "That did not work. Try again.");
        return;
      }

      setMessage(
        kind === "cancel"
          ? "Cancelled. The link no longer works."
          : `A new link was emailed to ${pack.parentEmail}. The old one no longer works.`,
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  const fileLink = (id: string) => (
    <a
      className="font-semibold text-(--accent) underline underline-offset-2"
      href={`/api/admissions/${pack.id}/files/${id}`}
      key={id}
    >
      {fileName.get(id) ?? "File"}
    </a>
  );

  function renderAnswer(question: Question) {
    const value = pack.answers[question.key];

    switch (question.type) {
      case "choice": {
        const chosen = optionsOf(question, pack.answers).find(
          (option) => option.value === answerText(value),
        );

        return chosen?.label ?? "";
      }
      case "confirm":
        return value === "yes" ? "Confirmed" : "";
      case "upload": {
        const ids = filesOf(value);

        return ids.length > 0 ? (
          <span className="flex flex-wrap gap-x-3">{ids.map(fileLink)}</span>
        ) : (
          ""
        );
      }
      case "rows": {
        const rows = rowsOf(value);

        return rows.length > 0 ? (
          <ul className="space-y-1">
            {rows.map((row, index) => (
              <li key={index}>
                {question.columns.map((column, columnIndex) => {
                  const cell = row[column.key];

                  if (!cell) return null;

                  return (
                    <span key={column.key}>
                      {columnIndex > 0 ? " · " : ""}
                      {column.type === "upload" ? fileLink(cell) : cell}
                    </span>
                  );
                })}
              </li>
            ))}
          </ul>
        ) : (
          ""
        );
      }
      case "date":
        return formatDate(answerText(value));
      default:
        return answerText(value);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        description={`${pack.parentName} · ${pack.parentEmail}`}
        title={pack.childName || "Admission pack"}
      />

      <section className="panel space-y-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`pill ${status.tone}`}>{status.label}</span>
          <span className="text-sm text-(--secondary)">
            Invited {formatTimestamp(pack.invitedAt)}
            {pack.lastSavedAt
              ? ` · Last saved ${formatTimestamp(pack.lastSavedAt)}`
              : ""}
            {pack.submittedAt
              ? ` · Submitted ${formatTimestamp(pack.submittedAt)}`
              : ""}
          </span>
        </div>
        <p className="text-sm leading-6 text-(--secondary)">
          {classLabels[pack.school.className]}, {dayLabels[pack.school.days]},
          from {formatDate(pack.school.startDate)}.
          {open
            ? ` The parent's link works until ${formatTimestamp(pack.tokenExpiresAt)}.`
            : ""}
        </p>
        <div className="flex flex-wrap gap-3">
          {pack.envelopeId ? (
            <ShellButton href={`/envelopes/${pack.envelopeId}`}>
              Open the signing envelope
            </ShellButton>
          ) : null}
          <ShellButton
            href={`/api/admissions/${pack.id}/preview`}
            inNewTab
            variant="secondary"
          >
            Preview the filled pack
          </ShellButton>
          {open ? (
            <>
              <ShellButton
                loading={busy === "resend"}
                onClick={() => void act("resend")}
                variant="secondary"
              >
                Email a new link
              </ShellButton>
              <ShellButton
                loading={busy === "cancel"}
                onClick={() => void act("cancel")}
                variant="ghost"
              >
                Cancel this pack
              </ShellButton>
            </>
          ) : null}
        </div>
        {message ? (
          <p className="text-sm font-semibold text-(--fg)" role="status">
            {message}
          </p>
        ) : null}
      </section>

      {admissionSections.map((section) => {
        const questions = section.questions.filter((question) =>
          isVisible(question, pack.answers),
        );

        return (
          <section className="panel space-y-3 p-5 sm:p-7" key={section.id}>
            <h2 className="text-lg font-extrabold text-(--fg)">
              {section.title}
            </h2>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              {questions.map((question) => {
                const answer = renderAnswer(question);

                return (
                  <div className="contents" key={question.key}>
                    <dt className="text-sm font-semibold text-(--secondary)">
                      {question.label}
                    </dt>
                    <dd className="whitespace-pre-wrap text-sm text-(--fg)">
                      {answer === "" ? (
                        <span className="text-(--tertiary)">Not answered</span>
                      ) : (
                        answer
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
