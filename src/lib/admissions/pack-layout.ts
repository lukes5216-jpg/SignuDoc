// Where everything goes in the Klankeland Admission Pack 2027
// (10_Klankeland_Admission_Pack_2027_SignuDoc.pdf, version 18 December
// 2026). Coordinates are PDF points measured from the top left of the page,
// as read from the template's own table lines and characters. A new version
// of the template needs these measured again.

export const PACK_PAGE_COUNT = 19;
export const PAGE_HEIGHT = 841.889764;
export const PAGE_WIDTH = 595.303937;

/** x0, top, x1, bottom */
export type Box = readonly [number, number, number, number];

const cell = (x0: number, x1: number, top: number, bottom: number): Box => [
  x0,
  top,
  x1,
  bottom,
];

/** A tick box: the ☐ character's box. */
const tick = (x0: number, top: number): Box => [x0, top, x0 + 9.4, top + 10.5];

/** An underscore blank, ______. */
const blank = (x0: number, x1: number, top: number, bottom: number): Box => [
  x0,
  top,
  x1,
  bottom,
];

// Signature tables: Name and capacity | Signature | Date | Place.
const SIGN_NAME: [number, number] = [57, 217];
const SIGN_SIGNATURE: [number, number] = [217, 347];
const SIGN_DATE: [number, number] = [347, 447];
const SIGN_PLACE: [number, number] = [447, 539];

export type SignatureRow = {
  /** 1-based page */
  page: number;
  top: number;
  bottom: number;
};

export const signatureRow = (row: SignatureRow) => ({
  date: cell(SIGN_DATE[0], SIGN_DATE[1], row.top, row.bottom),
  name: cell(SIGN_NAME[0], SIGN_NAME[1], row.top, row.bottom),
  place: cell(SIGN_PLACE[0], SIGN_PLACE[1], row.top, row.bottom),
  signature: cell(SIGN_SIGNATURE[0], SIGN_SIGNATURE[1], row.top, row.bottom),
  /** The signature, date and place cells together. */
  span: cell(SIGN_SIGNATURE[0], SIGN_PLACE[1], row.top, row.bottom),
});

/** One per signed document: Parent 1's row, Parent 2's row, the School's. */
export const signatureTables: {
  document: string;
  parent1: SignatureRow;
  parent2: SignatureRow;
  school?: SignatureRow;
}[] = [
  {
    document: "01 Application Form",
    parent1: { bottom: 275, page: 3, top: 240 },
    parent2: { bottom: 310, page: 3, top: 275 },
  },
  {
    document: "02 Enrolment and Fee Agreement",
    parent1: { bottom: 448, page: 9, top: 413 },
    parent2: { bottom: 483, page: 9, top: 448 },
    school: { bottom: 413, page: 9, top: 370 },
  },
  {
    document: "03 Medical Information",
    parent1: { bottom: 141, page: 13, top: 105 },
    parent2: { bottom: 176, page: 13, top: 141 },
  },
  {
    document: "04 Privacy Notice and Consent",
    parent1: { bottom: 524, page: 16, top: 489 },
    parent2: { bottom: 559, page: 16, top: 524 },
  },
  {
    document: "05 Collection Authorisation",
    parent1: { bottom: 733, page: 17, top: 698 },
    parent2: { bottom: 768, page: 17, top: 733 },
  },
  {
    document: "07 Parent Indemnity",
    parent1: { bottom: 553, page: 19, top: 518 },
    parent2: { bottom: 588, page: 19, top: 553 },
    school: { bottom: 623, page: 19, top: 588 },
  },
];

/** Pages with "Initials: School ___ Parent 1 ___ Parent 2 ___" at the foot. */
export const footerInitialPages = [4, 5, 6, 7, 8, 9, 10, 18, 19];
export const footerInitials = {
  parent1: blank(446.1, 472.8, 784.4, 792.4),
  parent2: blank(511.9, 538.5, 784.4, 792.4),
  school: blank(380.3, 407.0, 784.4, 792.4),
};

/** Initials next to a clause, for Parent 1 (Parent 2 is not signing). */
export const clauseInitials: { page: number; what: string; box: Box }[] = [
  { box: blank(191.3, 226.3, 455.6, 466.1), page: 6, what: "clause 6.3" },
  { box: blank(177.3, 212.4, 731.9, 742.4), page: 7, what: "clause 13.1" },
  { box: blank(417.0, 452.1, 309.1, 319.6), page: 8, what: "clause 14" },
  { box: blank(417.0, 452.1, 423.1, 433.6), page: 8, what: "clause 15" },
  { box: blank(417.2, 452.2, 278.9, 289.4), page: 12, what: "Part B" },
  { box: blank(417.0, 452.1, 649.2, 659.7), page: 18, what: "clause 3" },
  { box: blank(417.0, 452.1, 170.1, 180.6), page: 19, what: "clause 4" },
];

// 01 Application Form
const A = { x0: 227, x1: 539 };
const P1 = { x0: 207, x1: 373 };
const P2 = { x0: 373, x1: 539 };

export const application = {
  child: {
    current_school: cell(A.x0, A.x1, 455, 485),
    dob: cell(A.x0, A.x1, 330, 351),
    full_names: cell(A.x0, A.x1, 288, 309),
    home_language: cell(A.x0, A.x1, 403, 424),
    id: cell(A.x0, A.x1, 351, 382),
    other_languages: cell(A.x0, A.x1, 424, 455),
    preferred_name: cell(A.x0, A.x1, 309, 330),
    sex: cell(A.x0, A.x1, 382, 403),
    siblings: cell(A.x0, A.x1, 599, 629),
    start_date: cell(A.x0, A.x1, 485, 506),
    surname: cell(A.x0, A.x1, 267, 288),
  },
  classTicks: { small: tick(325.5, 511.7), standard: tick(232.1, 511.7) },
  dayTicks: {
    "2": tick(232.1, 542.4),
    "3": tick(287.0, 542.4),
    "5": tick(341.9, 542.4),
  },
  hourTicks: { "1230": tick(232.1, 573.1), "1400": tick(401.9, 573.1) },
  // Page 1 rows, then page 2 rows.
  parentRowsPage1: {
    cell: [755, 776],
    id: [713, 734],
    name: [692, 713],
    relationship: [734, 755],
  } as Record<string, [number, number]>,
  parentRowsPage2: {
    address: [96, 117],
    email: [75, 96],
    employer: [138, 169],
    lives_with: [190, 221],
    occupation: [117, 138],
    work_tel: [169, 190],
  } as Record<string, [number, number]>,
  parentColumns: { p1: P1, p2: P2 },
  maritalTicks: {
    Divorced: tick(434.4, 270.0),
    "Living together": tick(341.6, 270.0),
    Married: tick(282.0, 270.0),
    Other: tick(342.1, 282.1),
    Separated: tick(499.9, 270.0),
  } as Record<string, Box>,
  maritalOther: cell(386.4, 537, 281.0, 293.0),
  courtOrderTicks: { no: tick(324.1, 300.7), yes: tick(282.0, 300.7) },
  noContactTicks: { no: tick(324.1, 343.5), yes: tick(282.0, 343.5) },
  specialNeedsTicks: { no: tick(324.1, 448.3), yes: tick(282.0, 448.3) },
  specialNeedsDetails: cell(277, 539, 486, 507),
  account: {
    cell: cell(A.x0, A.x1, 633, 654),
    email: cell(A.x0, A.x1, 603, 633),
    id: cell(A.x0, A.x1, 582, 603),
    name: cell(A.x0, A.x1, 551, 582),
  },
  general: {
    anything_else: cell(A.x0, A.x1, 729, 760),
    heard_about: cell(A.x0, A.x1, 698, 729),
  },
  consentTick: tick(56.8, 162.5),
};

// 02 Enrolment and Fee Agreement, page 4
export const enrolment = {
  account_holder: cell(A.x0, A.x1, 339, 370),
  child: cell(A.x0, A.x1, 205, 236),
  classTicks: { small: tick(325.5, 241.1), standard: tick(232.1, 241.1) },
  dayTicks: {
    "2": tick(232.1, 271.8),
    "3": tick(287.0, 271.8),
    "5": tick(341.9, 271.8),
  },
  hourTicks: { "1230": tick(414.3, 271.8), "1400": tick(488.5, 271.8) },
  parent1: cell(A.x0, A.x1, 144, 174),
  parent2: cell(A.x0, A.x1, 174, 205),
  paymentTicks: { monthly: tick(232.1, 302.5), quarterly: tick(292.8, 302.5) },
  start_date: cell(A.x0, A.x1, 318, 339),
};

// 03 Medical Information, pages 11 and 12
const M = { x0: 257, x1: 539 };

export const medical = {
  allergies: cell(M.x0, M.x1, 288, 318),
  allergy_action: cell(M.x0, M.x1, 318, 349),
  child: cell(M.x0, M.x1, 152, 173),
  conditions: cell(M.x0, M.x1, 392, 435),
  development: cell(M.x0, M.x1, 498, 541),
  diet: cell(M.x0, M.x1, 541, 572),
  dob: cell(M.x0, M.x1, 173, 194),
  doctor: cell(M.x0, M.x1, 257, 288),
  health_other: cell(M.x0, M.x1, 572, 593),
  medical_aid: cell(M.x0, M.x1, 194, 215),
  medical_aid_main_member: cell(M.x0, M.x1, 236, 257),
  medical_aid_number: cell(M.x0, M.x1, 215, 236),
  medicine: cell(M.x0, M.x1, 435, 456),
  epipenTicks: { no: tick(304.1, 354.3), yes: tick(262.0, 354.3) },
  immunisedTicks: { no: tick(304.1, 460.9), yes: tick(262.0, 460.9) },
  emergencyContactRows: [
    [661, 686],
    [686, 711],
  ] as [number, number][],
  emergencyContactColumns: {
    cell: [317, 427],
    name: [57, 207],
    other: [427, 539],
    relationship: [207, 317],
  } as Record<string, [number, number]>,
  medicineRows: [
    [673, 704],
    [704, 734],
  ] as [number, number][],
  medicineColumns: {
    doctor: [442, 539],
    dose: [187, 262],
    medicine: [57, 187],
    when: [262, 442],
  } as Record<string, [number, number]>,
  applicableTicks: { no: tick(204.0, 762.9), yes: tick(131.6, 762.9) },
};

// 04 Privacy Notice and Consent, page 16
export const privacy = {
  child: blank(144.9, 401.7, 77.6, 88.1),
  consentRows: [160.4, 203.2, 246.0, 276.7, 307.4, 350.2, 380.9],
  consentNoX: 462.9,
  consentYesX: 382.0,
};

// 05 Collection Authorisation, page 17
export const collection = {
  child: blank(144.9, 401.7, 116.0, 126.5),
  collectorColumns: {
    cell: [392, 477],
    id: [202, 302],
    id_copy: [477, 539],
    name: [57, 202],
    relationship: [302, 392],
  } as Record<string, [number, number]>,
  collectorRows: [
    [189, 217],
    [217, 245],
    [245, 273],
    [273, 301],
  ] as [number, number][],
  notCollectColumns: {
    name: [57, 257],
    order: [257, 539],
  } as Record<string, [number, number]>,
  notCollectRows: [
    [578, 606],
    [606, 634],
  ] as [number, number][],
};

// 07 Parent Indemnity, page 18
export const indemnity = {
  child: cell(A.x0, A.x1, 115, 145),
  parent1: cell(A.x0, A.x1, 145, 176),
  parent2: cell(A.x0, A.x1, 176, 207),
};
