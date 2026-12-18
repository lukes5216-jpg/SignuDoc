"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Brand } from "@/components/layout/brand";
import { ShellButton } from "@/components/shared/form-shell";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  admissionSections,
  answerText,
  classLabels,
  dayLabels,
  filesOf,
  formatDate,
  isVisible,
  MAX_UPLOADS_PER_QUESTION,
  optionsOf,
  type AnswerErrors,
  type AnswerRow,
  type Answers,
  type ChoiceQuestion,
  type Question,
  type RowsQuestion,
  type SchoolValues,
  validateAnswers,
} from "@/lib/admissions/form";

type UploadedFile = { fileName: string; id: string };

type Props = {
  files: UploadedFile[];
  initialAnswers: Answers;
  school: SchoolValues;
  token: string;
};

type SaveState = "error" | "idle" | "saved" | "saving";

const labelClass = "text-[0.9375rem] font-semibold leading-6 text-(--fg)";
const helpClass = "text-sm leading-6 text-(--secondary)";
const errorClass = "text-sm font-medium text-(--danger)";

function errorsForSection(sectionIndex: number, errors: AnswerErrors) {
  const keys = admissionSections[sectionIndex]!.questions.map((q) => q.key);

  return Object.fromEntries(
    Object.entries(errors).filter(([key]) =>
      keys.some(
        (questionKey) =>
          key === questionKey || key.startsWith(`${questionKey}.`),
      ),
    ),
  );
}

export function AdmissionForm({ files, initialAnswers, school, token }: Props) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [uploaded, setUploaded] = useState<Map<string, string>>(
    () => new Map(files.map((file) => [file.id, file.fileName])),
  );
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<AnswerErrors>({});
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const latest = useRef(answers);
  const saveTimer = useRef<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const section = admissionSections[step]!;
  const isLast = step === admissionSections.length - 1;

  // One save at a time, in order, so a slow save never lands after a newer
  // one and puts older answers back.
  const saveQueue = useRef<Promise<boolean>>(Promise.resolve(true));

  const save = useCallback((): Promise<boolean> => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }

    setSaveState("saving");

    const run = async () => {
      try {
        const response = await fetch(`/api/admission/${token}`, {
          body: JSON.stringify({ answers: latest.current }),
          headers: { "content-type": "application/json" },
          method: "PUT",
        });

        setSaveState(response.ok ? "saved" : "error");
        return response.ok;
      } catch {
        setSaveState("error");
        return false;
      }
    };

    saveQueue.current = saveQueue.current.then(run, run);
    return saveQueue.current;
  }, [token]);

  useEffect(() => {
    latest.current = answers;
  }, [answers]);

  useEffect(
    () => () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    },
    [],
  );

  function change(updater: (current: Answers) => Answers) {
    setAnswers((current) => {
      const next = updater(current);
      latest.current = next;
      return next;
    });

    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void save(), 900);
    setSaveState("idle");
  }

  function setValue(key: string, value: Answers[string]) {
    change((current) => {
      const next = { ...current, [key]: value };

      // The invoice email starts as the account holder's own address.
      if (key === "account_holder" && typeof value === "string") {
        const holderEmail = answerText(current[`${value}_email`]);
        const previous = answerText(current.account_email);
        const otherEmails = ["p1", "p2"].map((p) =>
          answerText(current[`${p}_email`]),
        );

        if (holderEmail && (!previous || otherEmails.includes(previous))) {
          next.account_email = holderEmail;
        }
      }

      return next;
    });

    if (errors[key]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }

  function goTo(index: number) {
    setStep(index);
    setErrors({});
    window.scrollTo({ top: 0 });
    window.setTimeout(() => headingRef.current?.focus(), 50);
  }

  async function next() {
    const sectionErrors = errorsForSection(
      step,
      validateAnswers(answers, { complete: true }),
    );

    if (Object.keys(sectionErrors).length > 0) {
      setErrors(sectionErrors);
      window.setTimeout(() => {
        document
          .querySelector<HTMLElement>("[data-has-error='true']")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 30);
      return;
    }

    void save();
    goTo(step + 1);
  }

  async function submit() {
    const allErrors = validateAnswers(answers, { complete: true });

    if (Object.keys(allErrors).length > 0) {
      const first = admissionSections.findIndex(
        (_, index) =>
          Object.keys(errorsForSection(index, allErrors)).length > 0,
      );

      goTo(first);
      setErrors(errorsForSection(first, allErrors));
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      if (!(await save())) {
        setSubmitError(
          "Your answers could not be saved. Check your connection and try again.",
        );
        return;
      }

      const response = await fetch(`/api/admission/${token}/submit`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        errors?: AnswerErrors;
        signingUrl?: string | null;
      } | null;

      if (!response.ok) {
        if (payload?.errors && Object.keys(payload.errors).length > 0) {
          const first = admissionSections.findIndex(
            (_, index) =>
              Object.keys(errorsForSection(index, payload.errors!)).length > 0,
          );

          if (first >= 0 && first !== step) {
            goTo(first);
          }

          setErrors(
            errorsForSection(first >= 0 ? first : step, payload.errors),
          );
        }

        setSubmitError(
          payload?.error ??
            "The form could not be submitted. Please try again.",
        );
        return;
      }

      if (payload?.signingUrl) {
        window.location.assign(payload.signingUrl);
        return;
      }

      setDone(true);
    } catch {
      setSubmitError(
        "The form could not be submitted. Check your connection and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function uploadFile(file: File): Promise<UploadedFile | null> {
    const body = new FormData();
    body.append("file", file);

    const response = await fetch(`/api/admission/${token}/files`, {
      body,
      method: "POST",
    });
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
      file?: UploadedFile;
    } | null;

    if (!response.ok || !payload?.file) {
      throw new Error(payload?.error ?? "The file could not be uploaded.");
    }

    setUploaded((current) =>
      new Map(current).set(payload.file!.id, payload.file!.fileName),
    );
    return payload.file;
  }

  async function removeFile(id: string) {
    await fetch(`/api/admission/${token}/files/${id}`, {
      method: "DELETE",
    }).catch(() => undefined);
    setUploaded((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }

  if (done) {
    return (
      <Frame>
        <section className="panel space-y-3 p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold text-(--fg)">Thank you</h1>
          <p className={helpClass}>
            The admission pack has been filled in with your answers and emailed
            to you to sign. Open that email and follow its link to sign.
          </p>
        </section>
      </Frame>
    );
  }

  return (
    <Frame
      aside={
        <nav aria-label="Form sections" className="panel p-3">
          <ol className="space-y-0.5">
            {admissionSections.map((entry, index) => (
              <li key={entry.id}>
                <button
                  aria-current={index === step ? "step" : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                    index === step
                      ? "bg-(--surface) font-bold text-(--fg)"
                      : "font-medium text-(--secondary) hover:bg-(--surface)"
                  }`}
                  onClick={() => {
                    void save();
                    goTo(index);
                  }}
                  type="button"
                >
                  {index + 1}. {entry.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      }
    >
      <section className="panel space-y-6 p-5 sm:p-8">
        <header className="space-y-2">
          <p className="text-sm font-semibold text-(--secondary)">
            Step {step + 1} of {admissionSections.length}
          </p>
          <h1
            className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg) outline-none"
            ref={headingRef}
            tabIndex={-1}
          >
            {section.title}
          </h1>
          {section.intro ? <p className={helpClass}>{section.intro}</p> : null}
        </header>

        {section.id === "place" ? (
          <dl className="well grid gap-2 p-4 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
            <dt className="font-semibold text-(--secondary)">Class</dt>
            <dd className="text-(--fg)">{classLabels[school.className]}</dd>
            <dt className="font-semibold text-(--secondary)">Days</dt>
            <dd className="text-(--fg)">{dayLabels[school.days]}</dd>
            <dt className="font-semibold text-(--secondary)">Start date</dt>
            <dd className="text-(--fg)">{formatDate(school.startDate)}</dd>
          </dl>
        ) : null}

        <div className="space-y-6">
          {section.questions
            .filter((question) => isVisible(question, answers))
            .map((question) => (
              <QuestionField
                answers={answers}
                error={errors[question.key]}
                errors={errors}
                key={question.key}
                onRemoveFile={removeFile}
                onUpload={uploadFile}
                question={question}
                setValue={setValue}
                uploaded={uploaded}
              />
            ))}
        </div>

        {isLast ? (
          <p className={helpClass}>
            When you continue, your answers are written into the admission pack
            (the Application Form, Enrolment and Fee Agreement, Medical
            Information, Privacy Notice, Collection Authorisation and Parent
            Indemnity). You then read the completed pack and sign it.
          </p>
        ) : null}

        {submitError ? (
          <p className={errorClass} role="alert">
            {submitError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--border) pt-5">
          <div className="flex gap-3">
            {step > 0 ? (
              <ShellButton
                onClick={() => {
                  void save();
                  goTo(step - 1);
                }}
                variant="secondary"
              >
                Back
              </ShellButton>
            ) : null}
            {isLast ? (
              <ShellButton loading={isSubmitting} onClick={() => void submit()}>
                Continue to sign
              </ShellButton>
            ) : (
              <ShellButton onClick={() => void next()}>Next</ShellButton>
            )}
          </div>
          <SaveIndicator state={saveState} />
        </div>
      </section>
    </Frame>
  );
}

function Frame({
  aside,
  children,
}: {
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Brand href="#" />
        <span className="text-sm font-semibold text-(--secondary)">
          Admission form 2027
        </span>
      </header>
      <main className="mx-auto grid max-w-6xl gap-5 px-5 pb-16 lg:grid-cols-[260px_minmax(0,1fr)]">
        {aside ? <div className="hidden lg:block">{aside}</div> : null}
        <div className={aside ? "" : "lg:col-span-2"}>{children}</div>
      </main>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const text = {
    error: "Not saved. Check your connection.",
    idle: "",
    saved: "Saved",
    saving: "Saving...",
  }[state];

  return (
    <span
      aria-live="polite"
      className={`text-sm ${state === "error" ? "font-semibold text-(--danger)" : "text-(--tertiary)"}`}
    >
      {text}
    </span>
  );
}

type FieldProps = {
  answers: Answers;
  error?: string;
  errors: AnswerErrors;
  onRemoveFile: (id: string) => Promise<void>;
  onUpload: (file: File) => Promise<UploadedFile | null>;
  question: Question;
  setValue: (key: string, value: Answers[string]) => void;
  uploaded: Map<string, string>;
};

function QuestionField(props: FieldProps) {
  const { answers, error, question, setValue } = props;
  const id = useId();
  const value = answers[question.key];
  const optional =
    question.required === false ? (
      <span className="font-normal text-(--tertiary)"> (optional)</span>
    ) : null;
  const help = question.help ? (
    <p className={helpClass} id={`${id}-help`}>
      {question.help}
    </p>
  ) : null;
  const errorText = error ? (
    <p className={errorClass} id={`${id}-error`}>
      {error}
    </p>
  ) : null;
  const describedBy =
    [question.help ? `${id}-help` : "", error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;

  if (question.type === "choice") {
    return (
      <ChoiceField
        {...props}
        describedBy={describedBy}
        errorText={errorText}
        help={help}
        optional={optional}
        question={question}
      />
    );
  }

  if (question.type === "confirm") {
    const statement =
      typeof question.statement === "function"
        ? question.statement(answers)
        : question.statement;

    return (
      <div className="space-y-2" data-has-error={error ? "true" : undefined}>
        <p className={labelClass}>{question.label}</p>
        <label className="well flex cursor-pointer items-start gap-3 p-4">
          <input
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            checked={value === "yes"}
            className="mt-1 size-5 shrink-0 accent-(--accent)"
            onChange={(event) =>
              setValue(question.key, event.target.checked ? "yes" : "")
            }
            type="checkbox"
          />
          <span className="text-[0.9375rem] leading-6 text-(--fg)">
            {statement}
          </span>
        </label>
        {errorText}
      </div>
    );
  }

  if (question.type === "upload") {
    return (
      <div className="space-y-2" data-has-error={error ? "true" : undefined}>
        <p className={labelClass}>
          {question.label}
          {optional}
        </p>
        {help}
        <UploadList
          describedBy={describedBy}
          ids={filesOf(value)}
          label={question.label}
          onChange={(ids) => setValue(question.key, ids)}
          onRemoveFile={props.onRemoveFile}
          onUpload={props.onUpload}
          uploaded={props.uploaded}
        />
        {errorText}
      </div>
    );
  }

  if (question.type === "rows") {
    return (
      <RowsField
        {...props}
        errorText={errorText}
        help={help}
        optional={optional}
        question={question}
      />
    );
  }

  const text = typeof value === "string" ? value : "";
  const common = {
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : undefined,
    id,
    maxLength: question.maxLength ?? (question.type === "longtext" ? 600 : 200),
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => setValue(question.key, event.target.value),
    value: text,
  };

  return (
    <div className="space-y-2" data-has-error={error ? "true" : undefined}>
      <label className={labelClass} htmlFor={id}>
        {question.label}
        {optional}
      </label>
      {help}
      {question.type === "longtext" ? (
        <Textarea {...common} rows={3} />
      ) : (
        <Input
          {...common}
          autoComplete={
            question.type === "email"
              ? "email"
              : question.type === "phone"
                ? "tel"
                : "off"
          }
          inputMode={question.type === "phone" ? "tel" : undefined}
          placeholder={
            "placeholder" in question ? question.placeholder : undefined
          }
          type={
            question.type === "date"
              ? "date"
              : question.type === "email"
                ? "email"
                : question.type === "phone"
                  ? "tel"
                  : "text"
          }
        />
      )}
      {errorText}
    </div>
  );
}

function ChoiceField({
  answers,
  describedBy,
  error,
  errorText,
  help,
  optional,
  question,
  setValue,
}: FieldProps & {
  describedBy?: string;
  errorText: React.ReactNode;
  help: React.ReactNode;
  optional: React.ReactNode;
  question: ChoiceQuestion;
}) {
  const labelId = useId();
  const current = answerText(answers[question.key]);

  return (
    <div className="space-y-2" data-has-error={error ? "true" : undefined}>
      <p className={labelClass} id={labelId}>
        {question.label}
        {optional}
      </p>
      {help}
      <div
        aria-describedby={describedBy}
        aria-labelledby={labelId}
        className="flex flex-wrap gap-2"
        role="radiogroup"
      >
        {optionsOf(question, answers).map((option) => {
          const selected = current === option.value;

          return (
            <button
              aria-checked={selected}
              className={`min-h-11 rounded-xl border-[1.5px] px-4 text-sm font-semibold transition ${
                selected
                  ? "border-(--accent) bg-(--accent) text-white"
                  : "border-(--border-strong) bg-(--paper) text-(--fg) hover:border-(--border-hover)"
              }`}
              key={option.value}
              onClick={() => setValue(question.key, option.value)}
              role="radio"
              type="button"
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {errorText}
    </div>
  );
}

function RowsField({
  errorText,
  errors,
  help,
  optional,
  question,
  answers,
  setValue,
  ...rest
}: FieldProps & {
  errorText: React.ReactNode;
  help: React.ReactNode;
  optional: React.ReactNode;
  question: RowsQuestion;
}) {
  const stored = Array.isArray(answers[question.key])
    ? (answers[question.key] as AnswerRow[])
    : [];
  const minRows =
    typeof question.minRows === "function"
      ? question.minRows(answers)
      : question.minRows;
  const rows: AnswerRow[] =
    stored.length >= Math.max(minRows, 1) || stored.length > 0
      ? stored
      : Array.from({ length: Math.max(minRows, 0) }, () => ({}));
  const hasError = Object.keys(errors).some((key) =>
    key.startsWith(`${question.key}.`),
  );

  const update = (index: number, key: string, value: string) => {
    const next = rows.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [key]: value } : row,
    );
    setValue(question.key, next);
  };

  return (
    <div
      className="space-y-3"
      data-has-error={errorText || hasError ? "true" : undefined}
    >
      <p className={labelClass}>
        {question.label}
        {optional}
      </p>
      {help}
      {rows.map((row, index) => (
        <fieldset className="well space-y-3 p-4" key={index}>
          <legend className="sr-only">
            {question.label}, {index + 1}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {question.columns.map((column) => {
              const cellError =
                errors[`${question.key}.${String(index)}.${column.key}`];
              const inputId = `${question.key}-${String(index)}-${column.key}`;

              if (column.type === "upload") {
                const fileId = row[column.key];

                return (
                  <div className="space-y-1.5 sm:col-span-2" key={column.key}>
                    <span className="text-sm font-semibold text-(--secondary)">
                      {column.label}{" "}
                      <span className="font-normal">(optional)</span>
                    </span>
                    <UploadList
                      ids={fileId ? [fileId] : []}
                      label={`${column.label} for ${row.name || `person ${String(index + 1)}`}`}
                      max={1}
                      onChange={(ids) =>
                        update(index, column.key, ids[0] ?? "")
                      }
                      onRemoveFile={rest.onRemoveFile}
                      onUpload={rest.onUpload}
                      uploaded={rest.uploaded}
                    />
                  </div>
                );
              }

              return (
                <div className="space-y-1.5" key={column.key}>
                  <label
                    className="text-sm font-semibold text-(--secondary)"
                    htmlFor={inputId}
                  >
                    {column.label}
                    {column.required ? null : (
                      <span className="font-normal"> (optional)</span>
                    )}
                  </label>
                  <Input
                    aria-invalid={cellError ? true : undefined}
                    autoComplete="off"
                    id={inputId}
                    inputMode={column.type === "phone" ? "tel" : undefined}
                    maxLength={column.maxLength ?? 200}
                    onChange={(event) =>
                      update(index, column.key, event.target.value)
                    }
                    type={column.type === "phone" ? "tel" : "text"}
                    value={row[column.key] ?? ""}
                  />
                  {cellError ? <p className={errorClass}>{cellError}</p> : null}
                </div>
              );
            })}
          </div>
          {rows.length > minRows ? (
            <button
              className="btn-quiet btn-quiet-danger min-h-10 px-3 text-sm"
              onClick={() =>
                setValue(
                  question.key,
                  rows.filter((_, rowIndex) => rowIndex !== index),
                )
              }
              type="button"
            >
              Remove
            </button>
          ) : null}
        </fieldset>
      ))}
      {rows.length < question.maxRows ? (
        <ShellButton
          onClick={() => setValue(question.key, [...rows, {}])}
          variant="secondary"
        >
          {question.addLabel}
        </ShellButton>
      ) : null}
      {errorText}
    </div>
  );
}

function UploadList({
  describedBy,
  ids,
  label,
  max = MAX_UPLOADS_PER_QUESTION,
  onChange,
  onRemoveFile,
  onUpload,
  uploaded,
}: {
  describedBy?: string;
  ids: string[];
  label: string;
  max?: number;
  onChange: (ids: string[]) => void;
  onRemoveFile: (id: string) => Promise<void>;
  onUpload: (file: File) => Promise<UploadedFile | null>;
  uploaded: Map<string, string>;
}) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function handle(fileList: FileList | null) {
    const chosen = [...(fileList ?? [])].slice(
      0,
      Math.max(0, max - ids.length),
    );

    if (chosen.length === 0) return;

    setBusy(true);
    setProblem(null);

    const added: string[] = [];

    try {
      for (const file of chosen) {
        const saved = await onUpload(file);
        if (saved) added.push(saved.id);
      }
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : "The file could not be uploaded.",
      );
    } finally {
      if (added.length > 0) onChange([...ids, ...added]);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {ids.length > 0 ? (
        <ul className="space-y-1.5">
          {ids.map((id) => (
            <li
              className="well flex items-center justify-between gap-3 px-3 py-2 text-sm"
              key={id}
            >
              <span className="truncate text-(--fg)">
                {uploaded.get(id) ?? "Uploaded file"}
              </span>
              <button
                className="btn-quiet btn-quiet-danger min-h-9 shrink-0 px-3"
                onClick={() => {
                  void onRemoveFile(id);
                  onChange(ids.filter((entry) => entry !== id));
                }}
                type="button"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {ids.length < max ? (
        <div>
          <label
            className={`btn-quiet inline-flex min-h-11 cursor-pointer items-center px-4 text-sm font-bold ${
              busy ? "pointer-events-none opacity-60" : ""
            }`}
            htmlFor={inputId}
          >
            {busy
              ? "Uploading..."
              : ids.length > 0
                ? "Add another file"
                : "Choose a photo or PDF"}
          </label>
          <input
            accept="image/*,application/pdf"
            aria-describedby={describedBy}
            aria-label={label}
            className="sr-only"
            disabled={busy}
            id={inputId}
            multiple={max > 1}
            onChange={(event) => {
              void handle(event.target.files);
              event.target.value = "";
            }}
            type="file"
          />
        </div>
      ) : null}
      {problem ? (
        <p className={errorClass} role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
