import assert from "node:assert/strict";
import test from "node:test";

import { packSigningFields } from "./fill-pack.ts";
import {
  childFullName,
  formatDate,
  referencedFileIds,
  sanitizeAnswers,
  validateAnswers,
  type Answers,
} from "./form.ts";

const complete: Answers = {
  child_preferred_name: "Annie",
  child_id: "2403030123081",
  child_sex: "Female",
  child_home_language: "Afrikaans",
  child_other_languages: "English",
  child_current_school: "Gogo at home (Mrs Nel)",
  siblings: "Jan van der Merwe (Bobbejaan class)",
  hours: "1400",
  payment_option: "monthly",
  p1_name: "Mrs Elmarie van der Merwe",
  p1_id: "8805050123089",
  p1_relationship: "Mother",
  p1_cell: "082 555 1234",
  p1_email: "elmarie@example.com",
  p1_address: "12 Jacaranda Street, Waterkloof Ridge, Pretoria, 0181",
  p1_occupation: "Attorney",
  p1_employer: "Smith Attorneys, 100 Main Road, Brooklyn, Pretoria",
  p1_work_tel: "012 345 6789",
  p1_lives_with: "yes",
  has_parent2: "yes",
  p2_name: "Mr Pieter Johannes van der Merwe",
  p2_id: "8601015009087",
  p2_relationship: "Father",
  p2_cell: "083 444 9876",
  p2_email: "pieter@example.com",
  p2_address: "12 Jacaranda Street, Waterkloof Ridge, Pretoria, 0181",
  p2_occupation: "Engineer",
  p2_employer: "Aurecon, Lynnwood Bridge Office Park",
  p2_work_tel: "",
  p2_lives_with: "yes",
  marital_status: "Other",
  marital_status_other: "Engaged",
  court_order: "no",
  no_contact_order: "yes",
  account_holder: "p2",
  account_email: "accounts@vdmerwe.co.za",
  special_needs: "yes",
  special_needs_details:
    "Mild peanut allergy (rash). Uses an asthma pump in winter.",
  medical_aid: "Discovery Classic Comprehensive",
  medical_aid_number: "123456789",
  medical_aid_main_member: "Pieter van der Merwe",
  doctor: "Dr L. Botha, 012 460 1111",
  allergies: "Peanuts: rash and swelling around the mouth within minutes",
  allergy_action:
    "Give Allergex syrup 5 ml and call us immediately. If breathing is difficult, use the EpiPen and call Netcare 911.",
  epipen: "yes",
  conditions: "Mild asthma",
  medicine: "None",
  immunised: "yes",
  development: "Speech therapy once a week",
  diet: "No pork",
  health_other: "",
  emergency_contacts: [
    {
      name: "Ouma Ria Botha",
      relationship: "Grandmother",
      cell: "082 111 2222",
      other: "012 999 8888",
    },
    {
      name: "Karin Smit",
      relationship: "Aunt",
      cell: "076 333 4444",
    },
  ],
  emergency_medicine: [
    {
      medicine: "EpiPen Jr: peanut anaphylaxis",
      dose: "0.15 mg",
      when: "Swelling of lips or tongue, difficulty breathing",
      doctor: "Dr L. Botha",
    },
  ],
  consent_1: "yes",
  consent_2: "yes",
  consent_3: "yes",
  consent_4: "no",
  consent_5: "yes",
  consent_6: "no",
  consent_7: "yes",
  collectors: [
    {
      name: "Ria Botha",
      id: "5501010123087",
      relationship: "Grandmother",
      cell: "082 111 2222",
    },
    {
      name: "Thabo Mokoena",
      id: "9001015800085",
      relationship: "Driver",
      cell: "071 222 3333",
    },
  ],
  not_collect: [
    {
      name: "John Doe",
      order: "Gauteng High Court, case 2025/12345, 3 May 2025",
    },
  ],
  collectors_agreed: "yes",
  heard_about: "A friend",
  anything_else: "Annie loves music and drawing.",
  sign_place: "Pretoria",
  info_correct: "yes",
  warranty: "yes",
  child_surname: "van der Merwe",
  child_full_names: "Anna Maria",
  child_dob: "2024-03-03",
  court_order_files: ["f2"],
  action_plan_files: ["f3"],
};

test("a complete form has no errors", () => {
  assert.deepEqual(validateAnswers(complete, { complete: true }), {});
});

test("missing answers are flagged only when submitting", () => {
  const partial: Answers = { child_surname: "Botha" };

  assert.ok(validateAnswers(partial, { complete: true }).child_full_names);
  assert.deepEqual(validateAnswers(partial, { complete: false }), {});
});

test("formats are checked while saving too", () => {
  const errors = validateAnswers(
    { child_dob: "2024-02-30", p1_cell: "12", p1_email: "not-an-email" },
    { complete: false },
  );

  assert.ok(errors.child_dob);
  assert.ok(errors.p1_cell);
  assert.ok(errors.p1_email);
});

test("without consent 1 the form cannot be submitted", () => {
  const errors = validateAnswers(
    { ...complete, consent_1: "no" },
    { complete: true },
  );

  assert.match(errors.consent_1 ?? "", /cannot go ahead/);
});

test("Parent 2's questions only count when there is a Parent 2", () => {
  const single: Answers = { ...complete, has_parent2: "no" };

  for (const key of Object.keys(single)) {
    if (key.startsWith("p2_")) delete single[key];
  }

  single.account_holder = "p1";
  assert.deepEqual(validateAnswers(single, { complete: true }), {});

  const twoButBlank = { ...single, has_parent2: "yes" };
  assert.ok(validateAnswers(twoButBlank, { complete: true }).p2_name);
});

test("the account cannot be in Parent 2's name without a Parent 2", () => {
  const errors = validateAnswers(
    { ...complete, account_holder: "p2", has_parent2: "no" },
    { complete: true },
  );

  assert.ok(errors.account_holder);
});

test("emergency medicine is only asked for with an EpiPen or pump", () => {
  const without = validateAnswers(
    {
      ...complete,
      emergency_medicine: [],
      epipen: "no",
      action_plan_files: [],
    },
    { complete: true },
  );
  const withIt = validateAnswers(
    { ...complete, emergency_medicine: [], epipen: "yes" },
    { complete: true },
  );

  assert.deepEqual(without, {});
  assert.ok(withIt.emergency_medicine);
});

test("rows are checked cell by cell", () => {
  const errors = validateAnswers(
    { ...complete, emergency_contacts: [{ name: "Ria" }] },
    { complete: true },
  );

  assert.ok(errors["emergency_contacts.0.cell"]);
  assert.ok(errors["emergency_contacts.0.relationship"]);
});

test("sanitizing keeps only known questions and shapes", () => {
  const clean = sanitizeAnswers({
    child_surname: "Botha",
    collectors: [{ evil: "x", name: "Ria" }, "nonsense"],
    hacker: "drop me",
    p1_name: 42,
  });

  assert.deepEqual(clean, {
    child_surname: "Botha",
    collectors: [{ name: "Ria" }],
  });
});

test("uploads are found in questions and rows", () => {
  assert.deepEqual([...referencedFileIds(complete)].sort(), ["f2", "f3"]);
});

test("names and dates read as the documents print them", () => {
  assert.equal(childFullName(complete), "Anna Maria van der Merwe");
  assert.equal(formatDate("2027-01-13"), "13 January 2027");
});

test("signing fields are on the page and where the Signing sheet says", () => {
  const { parent, school } = packSigningFields();
  const count = (fields: typeof parent, type: string) =>
    fields.filter((field) => field.type === type).length;

  for (const field of [...parent, ...school]) {
    assert.ok(field.x >= 0 && field.y >= 0);
    assert.ok(field.x + field.width <= 1 && field.y + field.height <= 1);
    assert.ok(field.page >= 1 && field.page <= 19);
  }

  // Six documents signed by the parent, two of them also by the School.
  assert.equal(count(parent, "signature"), 6);
  assert.equal(count(school, "signature"), 2);
  // Nine pages with initials at the foot, plus seven clauses for the parent.
  assert.equal(count(parent, "initials"), 16);
  assert.equal(count(school, "initials"), 9);
});
