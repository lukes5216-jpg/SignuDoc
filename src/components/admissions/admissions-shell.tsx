"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  formatTimestamp,
  statusLabels,
} from "@/components/admissions/admission-labels";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StatusPanel } from "@/components/shared/status-panel";
import { Input } from "@/components/ui/input";
import {
  classLabels,
  dayLabels,
  formatDate,
  type SchoolValues,
} from "@/lib/admissions/form";
import type { AdmissionStatus } from "@/lib/admissions/packs";

export type AdmissionListItem = {
  childName: string | null;
  envelopeId: string | null;
  id: string;
  invitedAt: number;
  lastSavedAt: number | null;
  parentEmail: string;
  parentName: string;
  school: SchoolValues;
  status: AdmissionStatus;
  submittedAt: number | null;
  tokenExpiresAt: number;
};

const selectClass =
  "min-h-12 w-full rounded-xl border-[1.5px] border-[var(--border-strong)] bg-[var(--paper)] px-4 py-3 text-sm text-[var(--fg)] outline-none focus-visible:border-[var(--accent)]";
const labelClass = "text-[0.8125rem] font-semibold text-(--secondary)";

const pageDescription =
  "Invite a family to fill in the admission form. Their answers go into the admission pack, which the parent then signs, and you sign last for the School.";

export function AdmissionsShell({
  loadError = false,
  packs,
}: {
  loadError?: boolean;
  packs: AdmissionListItem[];
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(packs.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    childName: "",
    className: "standard",
    days: "5",
    parentEmail: "",
    parentName: "",
    siblings: "",
    startDate: "2027-01-13",
  });

  const update = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function handleInvite(event: FormEvent) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsSaving(true);

    try {
      const response = await fetch("/api/admissions", {
        body: JSON.stringify({
          childName: form.childName,
          parentEmail: form.parentEmail,
          parentName: form.parentName,
          school: {
            className: form.className,
            days: form.days,
            siblings: form.siblings,
            startDate: form.startDate,
          },
        }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setError(payload?.error ?? "The invitation could not be sent.");
        return;
      }

      setNotice(`Invitation sent to ${form.parentEmail}.`);
      setForm((current) => ({
        ...current,
        childName: "",
        parentEmail: "",
        parentName: "",
        siblings: "",
      }));
      setShowForm(false);
      router.refresh();
    } catch {
      setError("The invitation could not be sent.");
    } finally {
      setIsSaving(false);
    }
  }

  if (loadError) {
    return (
      <div className="space-y-5">
        <PageHeader description={pageDescription} title="Admissions" />
        <StatusPanel
          action={{ href: "/admissions", label: "Retry" }}
          description="We couldn't load the admission packs. Try again in a moment."
          title="Couldn't load admissions"
          tone="error"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        action={
          showForm ? null : (
            <ShellButton onClick={() => setShowForm(true)}>
              Invite a family
            </ShellButton>
          )
        }
        description={pageDescription}
        title="Admissions"
      />

      {notice ? (
        <p
          className="panel px-6 py-4 text-sm font-semibold text-(--fg)"
          role="status"
        >
          {notice}
        </p>
      ) : null}

      {showForm ? (
        <form
          className="panel space-y-5 p-5 sm:p-7"
          data-animate="enter"
          onSubmit={(event) => void handleInvite(event)}
        >
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
              Invite a family
            </h2>
            <p className="text-sm leading-6 text-(--secondary)">
              The parent gets an email with a private link to the admission
              form. They fill it in, then sign the pack. You sign last.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5">
              <span className={labelClass}>Parent&apos;s name</span>
              <Input
                onChange={(event) => update("parentName")(event.target.value)}
                required
                value={form.parentName}
              />
            </label>
            <label className="grid gap-1.5">
              <span className={labelClass}>Parent&apos;s email</span>
              <Input
                onChange={(event) => update("parentEmail")(event.target.value)}
                required
                type="email"
                value={form.parentEmail}
              />
            </label>
            <label className="grid gap-1.5">
              <span className={labelClass}>Child&apos;s name (optional)</span>
              <Input
                onChange={(event) => update("childName")(event.target.value)}
                value={form.childName}
              />
            </label>
            <label className="grid gap-1.5">
              <span className={labelClass}>Start date</span>
              <Input
                onChange={(event) => update("startDate")(event.target.value)}
                required
                type="date"
                value={form.startDate}
              />
            </label>
            <label className="grid gap-1.5">
              <span className={labelClass}>Class</span>
              <select
                className={selectClass}
                onChange={(event) => update("className")(event.target.value)}
                value={form.className}
              >
                <option value="standard">{classLabels.standard}</option>
                <option value="small">{classLabels.small}</option>
              </select>
            </label>
            <label className="grid gap-1.5">
              <span className={labelClass}>Days per week</span>
              <select
                className={selectClass}
                onChange={(event) => update("days")(event.target.value)}
                value={form.days}
              >
                {(["2", "3", "5"] as const).map((days) => (
                  <option key={days} value={days}>
                    {dayLabels[days]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 sm:col-span-2">
              <span className={labelClass}>
                Brothers or sisters at Klankeland (optional)
              </span>
              <Input
                onChange={(event) => update("siblings")(event.target.value)}
                placeholder="The parent can correct it"
                value={form.siblings}
              />
            </label>
          </div>
          {error ? (
            <p className="text-sm font-medium text-(--danger)" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <ShellButton loading={isSaving} type="submit">
              Send invitation
            </ShellButton>
            {packs.length > 0 ? (
              <ShellButton
                onClick={() => {
                  setShowForm(false);
                  setError(null);
                }}
                variant="secondary"
              >
                Cancel
              </ShellButton>
            ) : null}
          </div>
        </form>
      ) : null}

      {packs.length > 0 ? (
        <section className="panel p-5 sm:p-7" data-animate="enter">
          <ul className="space-y-3">
            {packs.map((pack) => {
              const status = statusLabels[pack.status];

              return (
                <li key={pack.id}>
                  <Link
                    className="well flex flex-col gap-2 p-4 transition hover:brightness-[0.98] sm:flex-row sm:items-center sm:justify-between sm:p-5"
                    href={`/admissions/${pack.id}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-[1.0625rem] font-extrabold text-(--fg)">
                        {pack.childName || "Child not named yet"}
                      </p>
                      <p className="text-sm leading-6 text-(--secondary)">
                        {pack.parentName} · {pack.parentEmail}
                      </p>
                      <p className="text-sm leading-6 text-(--secondary)">
                        {classLabels[pack.school.className]},{" "}
                        {dayLabels[pack.school.days]}, from{" "}
                        {formatDate(pack.school.startDate)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                      <span className={`pill ${status.tone}`}>
                        {status.label}
                      </span>
                      <span className="text-xs text-(--tertiary)">
                        {pack.submittedAt
                          ? `Submitted ${formatTimestamp(pack.submittedAt)}`
                          : pack.lastSavedAt
                            ? `Last saved ${formatTimestamp(pack.lastSavedAt)}`
                            : `Invited ${formatTimestamp(pack.invitedAt)}`}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
