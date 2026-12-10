export const SCRIPTS = ["si", "ta"] as const;
export type Script = (typeof SCRIPTS)[number];

export const SCRIPT_LABEL: Record<Script, string> = { si: "Sinhala", ta: "Tamil" };
export const SCRIPT_PREFIX: Record<Script, "SI" | "TA"> = { si: "SI", ta: "TA" };

/** First part of public survey links: /sin/survey/{id} and /tam/survey/{id}. */
export const SURVEY_LANG: Record<Script, "sin" | "tam"> = { si: "sin", ta: "tam" };
export const surveyPath = (script: Script, token: string) => `/${SURVEY_LANG[script]}/survey/${token}`;

/**
 * A named set of scans inside one script (e.g. "Initial dataset", "School visit 2027").
 * Scans, surveys and writers (with their consent) belong to one dataset; nothing about writers is shared between datasets.
 */
export interface Dataset {
  id: string;
  script: Script;
  name: string;
  createdAt: number;
  createdBy: string;
}

export const INITIAL_DATASET_NAME = "Initial dataset";
/** Each script's first dataset: everything uploaded before datasets existed. */
export const initialDatasetId = (script: Script) => `${script}-initial`;
/** Older scans and surveys have no datasetId; they belong to the script's initial dataset. */
export const datasetOf = (x: { script: Script; datasetId?: string | null }) => x.datasetId || initialDatasetId(x.script);

export type Role = "admin" | "rater";
export type Phase = "pilot" | "main";

export interface UserDoc {
  email: string;
  displayName: string;
  role: Role;
  scripts: Script[];
  active: boolean;
  /** Pseudonymous rater label used in exports, e.g. "R03". */
  alias: string;
  createdAt: number;
  /** Joined through a study's public link (no password; tied to this browser). */
  public?: boolean;
  /** Rater login made by an admin (signs in with this username and a password; see lib/rater-login.ts). */
  username?: string;
  /** Rater logins: phone or email for contacting them (their `email` is a made-up sign-in address). */
  contact?: string;
  /** Self-reported at sign-up via a public link. */
  nativeReader?: boolean | null;
  ageGroup?: string | null;
  /** Main-study sign-up: exact age and occupation or education (self-reported). */
  age?: number | null;
  occupation?: string | null;
  /** Main study: whether the rater took the short tour before rating, or skipped it. */
  training?: "done" | "skipped" | null;
  consentedAt?: number | null;
  /** Ratings submitted since the last break, required or taken by leaving for long enough (see lib/breaks.ts). */
  ratedSinceBreak?: number;
  /** When this rater last submitted a rating (ms), to tell a pause long enough to count as the break. */
  lastRatedAt?: number | null;
  /** End of the current required break (ms); no rating is accepted before it. */
  breakUntil?: number | null;
}

export interface Participant {
  code: string;
  script: Script;
  /** Dataset this writer belongs to. Writers are per dataset: the same code in two datasets is two people (missing: the initial dataset). */
  datasetId?: string;
  phase: Phase;
  consentReceivedAt: number | null;
  consentVerifiedBy: string | null;
  status: "active" | "withdrawn";
  withdrawnAt: number | null;
  /** Random, stable ID used in public exports instead of the code. */
  writerId: string;
  notes: string;
  createdAt: number;
}

export type SampleStatus = "uploaded" | "qc_ok" | "rejected" | "excluded";

export interface Sample {
  id: string;
  participantCode: string;
  writerId: string;
  script: Script;
  phase: Phase;
  /** Dataset this scan belongs to (missing on older scans: the initial dataset). */
  datasetId?: string;
  pageNo: number;
  /** Paragraph number when a form page was split into paragraphs (shown as SI-001-1, SI-001-2); absent for a whole page. */
  part?: number | null;
  /** Full scanned page this paragraph was cut from (kept so the crop can be checked or redone). */
  sourcePath?: string | null;
  /** Where the crop sits on the source page, as fractions (0–1) of its width and height. */
  crop?: { x: number; y: number; w: number; h: number } | null;
  imagePath: string | null;
  /** Small JPEG preview for grids; null for older uploads (the full image is used instead). */
  thumbPath?: string | null;
  contentType: string;
  width: number;
  height: number;
  status: SampleStatus;
  /** Legacy: calibration anchors were removed. Older scans may still carry these fields; nothing reads them. */
  isAnchor?: boolean;
  anchorScores?: { overall: number | null; legibility: number | null; note: string } | null;
  uploadedAt: number;
  uploadedBy: string;
  /** When the paragraph was re-cut after upload (changes the image, so cached copies must be refreshed). */
  editedAt?: number | null;
}

export type Level = "akshara" | "word" | "line" | "paragraph";
export const LEVELS: Level[] = ["akshara", "word", "line", "paragraph"];

export interface Criterion {
  id: string;
  script: Script;
  rubricVersion: number;
  key: string;
  labelEn: string;
  labelLocal: string;
  description: string;
  level: Level;
  scaleMin: number;
  scaleMax: number;
  /** Names of the answer options from scaleMin up, for criteria that are choices rather than scores (English). */
  levels?: string[];
  active: boolean;
  order: number;
}

export interface Scale {
  min: number;
  max: number;
}

/** Main study: O and L on 1–10 (Tamil criteria too; Sinhala v12 criteria have their own scales). */
export const MAIN_SCALE: Scale = { min: 1, max: 10 };

/** Main study defaults: samples per form, and ratings per sample (aim, and the point a sample stops going out). */
export const MAIN_DEFAULTS = { formSize: 10, targetPerSample: 5, maxPerSample: 10 };

/** Main-study surveys: overall, legibility, rubric criteria and weak regions. */
export type StudyType = "rubric";
export type StudySampleMode = "all" | "selected";

/** Ignore retired study types still present in older databases. */
export const isSupportedStudy = (s: { type?: unknown }) => s.type === "rubric";
export const isSupportedRating = (r: { studyType?: unknown }) => r.studyType === "rubric";

/**
 * Who can rate a study. "link": anyone with the link fills in the sign-up form (default; progress stays on that browser).
 * "accounts": only raters an admin added, who sign in with a username and password and each rate every sample,
 * at their own pace, from any device.
 */
export type StudyAccess = "link" | "accounts";
export const isAccountsStudy = (s: { access?: StudyAccess | null }) => s.access === "accounts";
export const STUDY_LABEL: Record<StudyType, string> = { rubric: "Main study" };
export const STUDY_PATH: Record<StudyType, string> = { rubric: "/admin/main" };

export interface Study {
  id: string;
  script: Script;
  type: StudyType;
  /** Dataset its samples come from (missing on older surveys: the initial dataset). */
  datasetId?: string;
  title: string;
  instructions: string;
  sampleIds: string[];
  open: boolean;
  overallScale: Scale;
  /** Rubric studies only. */
  legibilityScale: Scale | null;
  rubricVersion: number | null;
  /** Missing on older studies: "link". */
  access?: StudyAccess;
  /** Accounts studies: the raters added to it (users ids). */
  raterIds?: string[];
  /** Public link id: anyone with /sin|tam/survey/{publicToken} can become a reader of this study (accounts studies: the sign-in page). */
  publicToken?: string | null;
  publicOpen?: boolean;
  /** Samples each public reader gets (null = all of the study's samples). Least-covered samples go first. */
  perReader?: number | null;
  /** Main study: share (%) of each reader's items shown again later, blinded, for rater-consistency checks. */
  repeatPct?: number | null;
  /** Main study: ratings each sample should reach (shown to admins). */
  targetPerSample?: number | null;
  /** Main study: a sample stops being handed out once it has this many ratings (null = no cap). */
  maxPerSample?: number | null;
  createdAt: number;
}

/** "anchor" is legacy (calibration anchors were removed); older items may still carry it. */
export type AssignmentKind = "anchor" | "normal" | "repeat";

export interface Assignment {
  id: string;
  studyId: string;
  raterId: string;
  sampleId: string;
  script: Script;
  kind: AssignmentKind;
  position: number;
  /** "skipped": the reader recognised the writer, so the item was left unrated. */
  status: "pending" | "done" | "skipped";
  /** Main study: which 10-sample form this item belongs to (1, 2, … when a reader asks for more). */
  batch?: number;
  createdAt: number;
}

export interface Region {
  /** Rubric criterion; empty for a flag. */
  criterionId: string;
  /** Normalised 0–1 coordinates relative to the full image. */
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
  /** Main study boxes (annotation protocol): issue tag from the closed list, letter part (A1), severity, or a flag. */
  issueTag?: string | null;
  part?: string | null;
  severity?: 2 | 3 | null;
  flag?: string | null;
}

export interface Rating {
  id: string;
  studyId: string;
  studyType: StudyType;
  assignmentId: string;
  raterId: string;
  sampleId: string;
  script: Script;
  kind: AssignmentKind;
  /** Null only when the rater marked the paragraph unscorable (Sinhala v12). */
  overall: number | null;
  /** Rubric studies only. */
  legibility: number | null;
  criterionScores: Record<string, number>;
  /** Sinhala v12: criteria answered "not applicable" (keys), a copying error, or an unscorable image and why. */
  notApplicable?: string[];
  copyError?: boolean;
  unscorable?: boolean;
  unscorableReason?: string;
  /** Tamil v0.5.1.5–v0.5.2.1 C7: the number of lines and of line gaps the rater counted (C7's level is in criterionScores). Not saved from v0.5.2.2, where the rater picks the level. */
  lineGaps?: { lines: number; affected: number } | null;
  regions: Region[];
  comment: string;
  /** Sinhala Rubric v1 only (dropped in v12): decoration flag (D) and crossings-out / overwriting. */
  decoration?: "none" | "present_ok" | "present_hurts" | null;
  alterations?: "none" | "1-2" | "3+" | null;
  /** Main study: the reader's form number and the item's place in their queue. */
  batch?: number | null;
  position?: number | null;
  durationMs: number;
  rubricVersion: number | null;
  submittedAt: number;
}
