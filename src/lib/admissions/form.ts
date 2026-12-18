// The Klankeland admission form: every question a parent answers before the
// admission pack is filled in and signed. It follows the field map
// (09_Parent_Form_Field_Map_2027.xlsx), section by section.
//
// One parent fills it in and signs for both. The answers are kept as a flat
// object of plain JSON values, keyed by question, so the same definition
// drives the form in the browser, the checks on the server and the filling
// of the PDF.

export type AnswerValue = string | string[] | AnswerRow[] | undefined;
export type AnswerRow = Record<string, string | undefined>;
export type Answers = Record<string, AnswerValue>;

/** What the School sets when it invites a family. The parent cannot change it. */
export type SchoolValues = {
  className: "small" | "standard";
  days: "2" | "3" | "5";
  /** YYYY-MM-DD */
  startDate: string;
  siblings?: string;
};

export type ChoiceOption = { label: string; value: string };

type BaseQuestion = {
  key: string;
  label: string;
  help?: string;
  /** Required unless this says otherwise. A function decides from the answers. */
  required?: boolean | ((answers: Answers) => boolean);
  /** Shown unless this says otherwise. Hidden questions are not checked. */
  visible?: (answers: Answers) => boolean;
  maxLength?: number;
};

export type TextQuestion = BaseQuestion & {
  type: "date" | "email" | "longtext" | "phone" | "text";
  placeholder?: string;
};

export type ChoiceQuestion = BaseQuestion & {
  type: "choice";
  options: ChoiceOption[] | ((answers: Answers) => ChoiceOption[]);
};

export type UploadQuestion = BaseQuestion & {
  type: "upload";
};

export type RowColumn = {
  key: string;
  label: string;
  type: "phone" | "text" | "upload";
  required?: boolean;
  maxLength?: number;
};

export type RowsQuestion = BaseQuestion & {
  type: "rows";
  columns: RowColumn[];
  minRows: number | ((answers: Answers) => number);
  maxRows: number;
  addLabel: string;
};

export type ConfirmQuestion = BaseQuestion & {
  type: "confirm";
  /** The statement the parent ticks to agree with. */
  statement: string | ((answers: Answers) => string);
};

export type Question =
  | ChoiceQuestion
  | ConfirmQuestion
  | RowsQuestion
  | TextQuestion
  | UploadQuestion;

export type Section = {
  id: string;
  title: string;
  intro?: string;
  questions: Question[];
};

export const MAX_TEXT = 200;
export const MAX_LONG_TEXT = 600;
export const MAX_UPLOADS_PER_QUESTION = 4;

const yesNo: ChoiceOption[] = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];

export const hasParent2 = (answers: Answers) => answers.has_parent2 === "yes";

const has = (key: string, value: string) => (answers: Answers) =>
  answers[key] === value;

function parentQuestions(prefix: "p1" | "p2"): Question[] {
  const visible = prefix === "p2" ? hasParent2 : undefined;

  return [
    {
      key: `${prefix}_name`,
      label: "Title and full names",
      placeholder: "For example: Mrs Anna Maria van der Merwe",
      type: "text",
      visible,
    },
    {
      key: `${prefix}_id`,
      label: "ID or passport number",
      type: "text",
      visible,
    },
    {
      key: `${prefix}_relationship`,
      label: "Relationship to the child",
      options: [
        { label: "Mother", value: "Mother" },
        { label: "Father", value: "Father" },
        { label: "Guardian", value: "Guardian" },
        { label: "Other", value: "Other" },
      ],
      type: "choice",
      visible,
    },
    {
      key: `${prefix}_cell`,
      label: "Cellphone number",
      type: "phone",
      visible,
    },
    {
      key: `${prefix}_email`,
      label: "Email address",
      help:
        prefix === "p1"
          ? "We send the admission pack to this address for you to sign."
          : undefined,
      type: "email",
      visible,
    },
    {
      key: `${prefix}_address`,
      label: "Residential address",
      help:
        prefix === "p1"
          ? "This is also your address for legal notices (clause 17.2 of the Enrolment and Fee Agreement)."
          : undefined,
      type: "longtext",
      visible,
    },
    {
      key: `${prefix}_occupation`,
      label: "Occupation",
      required: false,
      type: "text",
      visible,
    },
    {
      key: `${prefix}_employer`,
      label: "Employer and work address",
      required: false,
      type: "longtext",
      visible,
    },
    {
      key: `${prefix}_work_tel`,
      label: "Work telephone",
      required: false,
      type: "phone",
      visible,
    },
    {
      key: `${prefix}_lives_with`,
      label: "Does the child live with this parent?",
      options: yesNo,
      type: "choice",
      visible,
    },
  ];
}

export const admissionSections: Section[] = [
  {
    id: "child",
    title: "About the child",
    questions: [
      { key: "child_surname", label: "Surname", type: "text" },
      { key: "child_full_names", label: "Full names", type: "text" },
      {
        key: "child_preferred_name",
        label: "Preferred name",
        required: false,
        type: "text",
      },
      { key: "child_dob", label: "Date of birth", type: "date" },
      {
        key: "child_id",
        label: "ID number or birth certificate number",
        type: "text",
      },
      {
        key: "child_sex",
        label: "Sex",
        options: [
          { label: "Male", value: "Male" },
          { label: "Female", value: "Female" },
        ],
        type: "choice",
      },
      { key: "child_home_language", label: "Home language", type: "text" },
      {
        key: "child_other_languages",
        label: "Other languages the child understands",
        required: false,
        type: "text",
      },
      {
        key: "child_current_school",
        label: "Current school, day care or caregiver",
        required: false,
        type: "text",
      },
      {
        key: "siblings",
        label: "Brothers or sisters at Klankeland (names)",
        help: "The School has filled in what it knows. Please correct it if needed.",
        required: false,
        type: "text",
      },
    ],
  },
  {
    id: "place",
    title: "The place",
    intro:
      "The School set the class, days and start date when it offered the place. Please choose the hours and how you will pay.",
    questions: [
      {
        key: "hours",
        label: "Hours",
        help: "The school fee is the same for both.",
        options: [
          { label: "Until 12:30 (formal programme)", value: "1230" },
          { label: "Until 14:00 (with aftercare)", value: "1400" },
        ],
        type: "choice",
      },
      {
        key: "payment_option",
        label: "Payment option",
        help: "Monthly: 12 equal instalments on the 3rd of each month. Quarterly: 4 instalments on the 3rd of January, April, July and October.",
        options: [
          { label: "Monthly", value: "monthly" },
          { label: "Quarterly", value: "quarterly" },
        ],
        type: "choice",
      },
    ],
  },
  {
    id: "parent1",
    title: "Your details (Parent or guardian 1)",
    intro: "You fill in and sign the admission pack.",
    questions: parentQuestions("p1"),
  },
  {
    id: "parent2",
    title: "Parent or guardian 2",
    intro:
      "If there is a second parent or guardian, give their details. They do not sign: you sign for both of you.",
    questions: [
      {
        key: "has_parent2",
        label: "Is there a second parent or guardian?",
        options: yesNo,
        type: "choice",
      },
      ...parentQuestions("p2"),
    ],
  },
  {
    id: "family",
    title: "Family circumstances",
    questions: [
      {
        key: "marital_status",
        label: "Marital status of the parents",
        options: [
          { label: "Married", value: "Married" },
          { label: "Living together", value: "Living together" },
          { label: "Divorced", value: "Divorced" },
          { label: "Separated", value: "Separated" },
          { label: "Other", value: "Other" },
        ],
        type: "choice",
      },
      {
        key: "marital_status_other",
        label: "Please describe",
        maxLength: 40,
        type: "text",
        visible: has("marital_status", "Other"),
      },
      {
        key: "court_order",
        label:
          "Is there a court order, parenting plan or other arrangement about care of or contact with the child?",
        options: yesNo,
        type: "choice",
      },
      {
        key: "no_contact_order",
        label:
          "Is there anyone who, under a court order, may not collect or contact the child?",
        options: yesNo,
        type: "choice",
      },
      {
        key: "court_order_files",
        label: "Copy of the court order, parenting plan or arrangement",
        help: "A photo or PDF of each page.",
        type: "upload",
        visible: (answers) =>
          answers.court_order === "yes" || answers.no_contact_order === "yes",
      },
    ],
  },
  {
    id: "account",
    title: "Account",
    intro: "Invoices and statements go to the account holder.",
    questions: [
      {
        key: "account_holder",
        label: "In whose name will the account be?",
        options: (answers) => [
          {
            label: answerText(answers.p1_name) || "Parent or guardian 1",
            value: "p1",
          },
          ...(hasParent2(answers)
            ? [
                {
                  label: answerText(answers.p2_name) || "Parent or guardian 2",
                  value: "p2",
                },
              ]
            : []),
        ],
        type: "choice",
      },
      {
        key: "account_email",
        label: "Email address for invoices and statements",
        help: "Starts as the account holder's email. You can change it.",
        type: "email",
      },
    ],
  },
  {
    id: "health",
    title: "Health",
    intro:
      "We ask only so we can care for your child safely. Only the staff who care for your child see it.",
    questions: [
      {
        key: "special_needs",
        label:
          "Does the child have any allergy, medical condition, disability or special need we should know about?",
        options: yesNo,
        type: "choice",
      },
      {
        key: "special_needs_details",
        label: "Please give brief details",
        type: "longtext",
        visible: has("special_needs", "yes"),
      },
      {
        key: "medical_aid",
        label: "Medical aid and plan",
        required: false,
        type: "text",
      },
      {
        key: "medical_aid_number",
        label: "Membership number",
        required: false,
        type: "text",
      },
      {
        key: "medical_aid_main_member",
        label: "Main member's name",
        required: false,
        type: "text",
      },
      {
        key: "doctor",
        label: "Family doctor or paediatrician (name and telephone)",
        type: "text",
      },
      {
        key: "allergies",
        label:
          "Allergies (food, medicine, insect bites, other) and the reaction",
        help: "Write None if there are none.",
        type: "longtext",
      },
      {
        key: "allergy_action",
        label: "What should we do if an allergic reaction occurs?",
        required: false,
        type: "longtext",
        visible: (answers) => !isNone(answers.allergies),
      },
      {
        key: "epipen",
        label:
          "Does the child have an EpiPen or asthma pump that must be kept at the School?",
        options: yesNo,
        type: "choice",
      },
      {
        key: "conditions",
        label:
          "Medical conditions (for example asthma, epilepsy, diabetes, febrile convulsions)",
        help: "Write None if there are none.",
        type: "longtext",
      },
      {
        key: "medicine",
        label: "Medicine the child uses regularly",
        required: false,
        type: "text",
      },
      {
        key: "immunised",
        label:
          "Are the child's immunisations up to date according to the Road to Health booklet?",
        options: yesNo,
        type: "choice",
      },
      {
        key: "immunisation_files",
        label: "The immunisation pages of the Road to Health booklet",
        help: "Photos or a PDF. You can also hand in a copy at the School.",
        required: false,
        type: "upload",
      },
      {
        key: "development",
        label:
          "Development or therapy (for example speech, occupational or physiotherapy)",
        required: false,
        type: "text",
      },
      {
        key: "diet",
        label: "Dietary requirements (religious, vegetarian or other)",
        required: false,
        type: "text",
      },
      {
        key: "health_other",
        label: "Anything else we should know",
        required: false,
        type: "longtext",
      },
      {
        key: "emergency_contacts",
        label: "Emergency contacts (if we cannot reach you)",
        help: "Not the parents. At least one.",
        addLabel: "Add another contact",
        columns: [
          { key: "name", label: "Name", required: true, type: "text" },
          {
            key: "relationship",
            label: "Relationship to the child",
            required: true,
            type: "text",
          },
          { key: "cell", label: "Cellphone", required: true, type: "phone" },
          { key: "other", label: "Other telephone", type: "phone" },
        ],
        maxRows: 2,
        minRows: 1,
        type: "rows",
      },
      {
        key: "emergency_medicine",
        label: "Emergency medicine to be given at the School",
        help: "Hand the medicine to the teacher in its original packaging with the pharmacy label, with your child's action plan.",
        addLabel: "Add another medicine",
        columns: [
          {
            key: "medicine",
            label: "Name of the medicine and reason",
            required: true,
            type: "text",
          },
          { key: "dose", label: "Dose", required: true, type: "text" },
          {
            key: "when",
            label: "When it must be given (signs to look for)",
            required: true,
            type: "text",
          },
          {
            key: "doctor",
            label: "Prescribing doctor",
            required: true,
            type: "text",
          },
        ],
        maxRows: 2,
        minRows: 1,
        type: "rows",
        visible: has("epipen", "yes"),
      },
      {
        key: "action_plan_files",
        label: "Your child's action plan",
        help: "A photo or PDF of the action plan from the doctor.",
        type: "upload",
        visible: has("epipen", "yes"),
      },
    ],
  },
  {
    id: "consents",
    title: "Privacy and photos",
    intro:
      "Please answer Yes or No to each. You may change your choices in writing at any time. The Privacy Notice in the pack explains how the School uses your information.",
    questions: [
      {
        key: "consent_1",
        label:
          "1. The School may process my child's personal information, including health information, for the purposes in the Privacy Notice.",
        help: "Required for enrolment: without it the School cannot enrol your child.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_2",
        label:
          "2. The School may display my child's allergies and emergency action plan in the classroom and kitchen so that all staff know about them.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_3",
        label:
          "3. Photos and videos of my child may be taken for internal use: class records, portfolio and reports to parents.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_4",
        label:
          "4. Photos of my child may be shared in the class's closed messaging group with other parents of the class.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_5",
        label:
          "5. Photos of my child may appear on the School's website and social media (Facebook and Instagram), only if their face is not visible.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_6",
        label:
          "6. Photos of my child may appear on the School's website and social media in a group photo in which their face is visible.",
        options: yesNo,
        type: "choice",
      },
      {
        key: "consent_7",
        label:
          "7. My name and cellphone number may be shared with other parents of the class, including in the class's messaging group.",
        options: yesNo,
        type: "choice",
      },
    ],
  },
  {
    id: "collection",
    title: "Collecting your child",
    intro:
      "We only release your child to a parent or guardian, or to a person you list here. Parents need not be listed.",
    questions: [
      {
        key: "collectors",
        label: "People who may collect my child",
        help: "Up to four. The person shows their ID at the gate when we do not know them yet.",
        addLabel: "Add a person",
        columns: [
          { key: "name", label: "Full name", required: true, type: "text" },
          { key: "id", label: "ID number", required: true, type: "text" },
          {
            key: "relationship",
            label: "Relationship to the child",
            required: true,
            type: "text",
          },
          { key: "cell", label: "Cellphone", required: true, type: "phone" },
          { key: "id_copy", label: "Copy of their ID", type: "upload" },
        ],
        maxRows: 4,
        minRows: 0,
        required: false,
        type: "rows",
      },
      {
        key: "not_collect",
        label: "People who may not collect my child",
        help: "Only people a court order says may not collect or contact the child. Upload the order under Family circumstances.",
        addLabel: "Add a person",
        columns: [
          { key: "name", label: "Full name", required: true, type: "text" },
          {
            key: "order",
            label: "Court order (court, case number and date)",
            required: true,
            type: "text",
          },
        ],
        maxRows: 2,
        minRows: 1,
        type: "rows",
        visible: has("no_contact_order", "yes"),
      },
      {
        key: "collectors_agreed",
        label: "The people above",
        statement:
          "I confirm that the people I listed have agreed that their information may be given to the School for this purpose.",
        type: "confirm",
        visible: (answers) =>
          rowsOf(answers.collectors).length > 0 ||
          rowsOf(answers.not_collect).length > 0,
      },
    ],
  },
  {
    id: "general",
    title: "General",
    questions: [
      {
        key: "heard_about",
        label: "How did you hear about Klankeland?",
        required: false,
        type: "text",
      },
      {
        key: "anything_else",
        label: "Anything else you would like to tell us",
        required: false,
        type: "longtext",
      },
    ],
  },
  {
    id: "confirm",
    title: "Confirm and sign",
    intro:
      "Next you see the completed admission pack with your answers filled in, and sign it.",
    questions: [
      {
        key: "sign_place",
        label: "Place where you sign (town or city)",
        help: "Printed next to each of your signatures. The date is added when you sign.",
        maxLength: 40,
        type: "text",
      },
      {
        key: "info_correct",
        label: "Your information",
        statement:
          "I confirm that the information I gave is, to the best of my knowledge, correct and complete, and that I will tell the School if it changes.",
        type: "confirm",
      },
      {
        key: "warranty",
        label: "Signing for both parents",
        statement: (answers) => warrantyStatement(answers),
        type: "confirm",
      },
    ],
  },
];

/** What the signing parent warrants, as the form and the pack both say it. */
export function warrantyStatement(answers: Answers): string {
  return hasParent2(answers)
    ? "I sign every document in this pack for myself and on behalf of Parent or guardian 2. I warrant that I am authorised to do so, that Parent or guardian 2 agrees to its terms, and that they are bound by it as if they had signed it themselves."
    : "I warrant that I am the only parent or guardian whose signature is needed, and that I hold full parental responsibilities and rights for the child.";
}

export function answerText(value: AnswerValue): string {
  return typeof value === "string" ? value.trim() : "";
}

export function rowsOf(value: AnswerValue): AnswerRow[] {
  return Array.isArray(value)
    ? value.filter(
        (row): row is AnswerRow =>
          typeof row === "object" &&
          row !== null &&
          Object.values(row).some((cell) => (cell ?? "").trim() !== ""),
      )
    : [];
}

export function filesOf(value: AnswerValue): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

export function isNone(value: AnswerValue): boolean {
  const text = answerText(value).toLowerCase();

  return text === "" || /^(none|nil|n\/a|no|nee|geen)\.?$/.test(text);
}

export function optionsOf(
  question: ChoiceQuestion,
  answers: Answers,
): ChoiceOption[] {
  return typeof question.options === "function"
    ? question.options(answers)
    : question.options;
}

export function isVisible(question: Question, answers: Answers): boolean {
  return question.visible ? question.visible(answers) : true;
}

function isRequired(question: Question, answers: Answers): boolean {
  if (question.required === undefined) {
    return true;
  }

  return typeof question.required === "function"
    ? question.required(answers)
    : question.required;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value: string): boolean {
  if (!DATE.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");

  return /^[+\d][\d\s()-]*$/.test(value) && digits.length >= 9;
}

function checkText(
  type: "date" | "email" | "longtext" | "phone" | "text" | "upload",
  value: string,
  maxLength: number,
): string | null {
  if (value.length > maxLength) {
    return `Keep it under ${String(maxLength)} characters.`;
  }

  if (type === "email" && !EMAIL.test(value)) {
    return "Enter a valid email address.";
  }

  if (type === "phone" && !isValidPhone(value)) {
    return "Enter a valid phone number.";
  }

  if (type === "date" && !isValidDate(value)) {
    return "Enter a valid date.";
  }

  return null;
}

export type AnswerErrors = Record<string, string>;

/**
 * Checks the answers. Errors are keyed by question, or by question.row.column
 * for a row. With `complete: false` (saving a draft) only the format of what
 * was given is checked, not whether everything was answered.
 */
export function validateAnswers(
  answers: Answers,
  { complete }: { complete: boolean },
): AnswerErrors {
  const errors: AnswerErrors = {};

  for (const section of admissionSections) {
    for (const question of section.questions) {
      if (!isVisible(question, answers)) {
        continue;
      }

      const required = complete && isRequired(question, answers);
      const value = answers[question.key];

      switch (question.type) {
        case "choice": {
          const text = answerText(value);

          if (!text) {
            if (required) errors[question.key] = "Choose one.";
          } else if (
            !optionsOf(question, answers).some(
              (option) => option.value === text,
            )
          ) {
            errors[question.key] = "Choose one of the options.";
          }
          break;
        }
        case "confirm": {
          if (required && value !== "yes") {
            errors[question.key] = "Tick to confirm.";
          }
          break;
        }
        case "upload": {
          const files = filesOf(value);

          if (required && files.length === 0) {
            errors[question.key] = "Upload a copy.";
          } else if (files.length > MAX_UPLOADS_PER_QUESTION) {
            errors[question.key] =
              `Upload at most ${String(MAX_UPLOADS_PER_QUESTION)} files.`;
          }
          break;
        }
        case "rows": {
          const rows = rowsOf(value);
          const minRows =
            typeof question.minRows === "function"
              ? question.minRows(answers)
              : question.minRows;

          if (rows.length > question.maxRows) {
            errors[question.key] = `Add at most ${String(question.maxRows)}.`;
          } else if (complete && rows.length < minRows) {
            errors[question.key] =
              minRows === 1
                ? "Add at least one."
                : `Add at least ${String(minRows)}.`;
          }

          rows.forEach((row, index) => {
            for (const column of question.columns) {
              const cell = (row[column.key] ?? "").trim();
              const errorKey = `${question.key}.${String(index)}.${column.key}`;

              if (!cell) {
                if (complete && column.required) {
                  errors[errorKey] = "Required.";
                }
                continue;
              }

              const problem = checkText(
                column.type,
                cell,
                column.maxLength ?? MAX_TEXT,
              );

              if (problem) {
                errors[errorKey] = problem;
              }
            }
          });
          break;
        }
        default: {
          const text = answerText(value);

          if (!text) {
            if (required) errors[question.key] = "Required.";
            break;
          }

          const problem = checkText(
            question.type,
            text,
            question.maxLength ??
              (question.type === "longtext" ? MAX_LONG_TEXT : MAX_TEXT),
          );

          if (problem) {
            errors[question.key] = problem;
          }
        }
      }
    }
  }

  if (complete && answers.consent_1 === "no") {
    errors.consent_1 =
      "The School needs this consent to enrol your child. Without it the application cannot go ahead.";
  }

  if (complete && answers.account_holder === "p2" && !hasParent2(answers)) {
    errors.account_holder = "Choose one.";
  }

  return errors;
}

/** Keeps only the questions the form knows, in the shapes it expects. */
export function sanitizeAnswers(input: unknown): Answers {
  const answers: Answers = {};

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return answers;
  }

  const source = input as Record<string, unknown>;

  for (const section of admissionSections) {
    for (const question of section.questions) {
      const value = source[question.key];

      if (value === undefined || value === null) {
        continue;
      }

      if (question.type === "rows") {
        if (!Array.isArray(value)) continue;

        answers[question.key] = value
          .slice(0, question.maxRows)
          .filter(
            (row): row is Record<string, unknown> =>
              typeof row === "object" && row !== null && !Array.isArray(row),
          )
          .map((row) => {
            const clean: AnswerRow = {};

            for (const column of question.columns) {
              const cell = row[column.key];

              if (typeof cell === "string") {
                clean[column.key] = cell.slice(0, 1000);
              }
            }

            return clean;
          });
      } else if (question.type === "upload") {
        if (!Array.isArray(value)) continue;

        answers[question.key] = value
          .filter((entry): entry is string => typeof entry === "string")
          .slice(0, MAX_UPLOADS_PER_QUESTION + 2);
      } else if (typeof value === "string") {
        answers[question.key] = value.slice(0, 2000);
      }
    }
  }

  return answers;
}

/** Every file id the answers point to, rows included. */
export function referencedFileIds(answers: Answers): Set<string> {
  const ids = new Set<string>();

  for (const section of admissionSections) {
    for (const question of section.questions) {
      if (question.type === "upload") {
        for (const id of filesOf(answers[question.key])) ids.add(id);
      }

      if (question.type === "rows") {
        for (const row of rowsOf(answers[question.key])) {
          for (const column of question.columns) {
            const cell = row[column.key];

            if (column.type === "upload" && cell) ids.add(cell);
          }
        }
      }
    }
  }

  return ids;
}

/** The child's names as the documents print them. */
export function childFullName(answers: Answers): string {
  return [
    answerText(answers.child_full_names),
    answerText(answers.child_surname),
  ]
    .filter(Boolean)
    .join(" ");
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** 2027-01-13 as 13 January 2027. Anything else as it is. */
export function formatDate(value: string | undefined): string {
  if (!value || !isValidDate(value)) {
    return value ?? "";
  }

  const [year, month, day] = value.split("-").map(Number);

  return `${String(day)} ${MONTHS[month! - 1]!} ${String(year)}`;
}

export const classLabels: Record<SchoolValues["className"], string> = {
  small: "Small class (toddlers who still wear nappies)",
  standard: "Standard class",
};

export const dayLabels: Record<SchoolValues["days"], string> = {
  "2": "2 days per week",
  "3": "3 days per week",
  "5": "5 days per week",
};
