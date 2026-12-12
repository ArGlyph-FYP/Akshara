import type { ReactNode } from "react";
import { SAVE_EXIT_EN, type SaveExitText } from "../save-exit";
import type { Script } from "../types";
import * as si from "./si";
import * as ta from "./ta";
import type { Bands, ScoreQuestion } from "./si";
import { GUIDE_UI, siGuide, type CriterionGuide, type GuideUi } from "./si-guide";

/** One short block of the help dialog: a badge (a step number, or ✕), a title and a few short points. */
export interface HelpGroup {
  code: string;
  /** Card colour (strip, tint, badge and title). */
  color: string;
  title: string;
  points: string[];
}

/** A short hint under the scan toolbar, shown as an icon chip. */
export interface Hint {
  icon: "zoom" | "drag" | "draw" | "optional";
  text: string;
}

/** A heading shown above the first criterion of a block (Sinhala A6; the three Tamil groups). */
export interface ChoiceGroup {
  first: string;
  /** Criterion keys in the block, so its heading can show a tick once all are answered. */
  keys: string[];
  code: string;
  label: string;
  question: string;
  lookFor: string;
}

/**
 * Criteria answered by picking one described option (five levels, or four for the Tamil counts) instead of 1–10, with the
 * problem-to-criterion table in the help. Sinhala v12 adds "not applicable" and copy_error / unscorable boxes.
 * Tamil C7 was answered with the number of lines and of affected line gaps until v0.5.2.2; it now uses the four levels.
 */
export interface ChoiceRubric {
  criterion: (key: string) => si.SiCriterion | null;
  options: (key: string) => si.Option[];
  groups: ChoiceGroup[];
  /** "Not applicable" label; null when the rubric has no N/A (Tamil). */
  na: string | null;
  copyError: typeof si.COPY_ERROR_Q | null;
  unscorable: typeof si.UNSCORABLE_Q | null;
  /** Options run worst → best, left to right (Tamil), like the 1–10 scale; Sinhala lists the best option first. */
  worstFirst: boolean;
  required: string;
  withinBand: string;
  problemTitle: string;
  problemMap: typeof si.PROBLEM_MAP;
  problemNote: string;
  tieBreaksTitle: string;
  tieBreaks: string[];
  /**
   * When set, "look for" opens a side panel (Sinhala and Tamil, from Dec 2026), so the form stays short and the scan
   * stays in view; when null, it expands the text inline under the criterion.
   */
  guide?: { ui: GuideUi; get: (key: string) => CriterionGuide | null } | null;
  /** Example pictures for a criterion's help, in the form's language; null when it has none. */
  examples: (key: string) => ChoiceExamples | null;
}

/** A criterion's example pictures: a line saying what they are, the pictures, and what to notice. */
export interface ChoiceExamples {
  title: string;
  /** Label for the full-size view of a picture. */
  enlarge: string;
  intro: string;
  /**
   * `tag` is the green or red badge on the picture. Crops of writing carry their name (`title`) and what to notice
   * (`caption`) underneath; small drawings carry their name on the tag.
   */
  items: { src: string; tone: "good" | "mid" | "weak"; tag: string; small: boolean; title: string | null; caption: string | null }[];
  /** A rule that applies to all the pictures (empty when there is none). */
  note: string;
  /** Button that shows the rest of the pictures when only the first stronger and weaker ones are shown. */
  more: (n: number) => string;
}

/** Everything the main-study form shows that depends on the script: rubric text, box tags and the form's own wording. */
export interface FormRubric {
  /** Show criterion codes (A1, O, L…) to raters. Off for Tamil: raters see criterion names only. */
  showCodes: boolean;
  instructions: string[];
  /** When set, the help dialog shows these short groups instead of the instruction list. */
  helpGroups: HelpGroup[] | null;
  bandHowto: string;
  bandNames: Bands;
  overall: ScoreQuestion;
  legibility: ScoreQuestion;
  /** Ask L straight after O (both rubrics do now). */
  legibilityFirst: boolean;
  criteriaIntro: string;
  /** `bands` is null for choice criteria (Sinhala v12), which take their options from `choices`. */
  criterionText: (key: string) => { code: string; label: string; lookFor: string; bands: Bands | null } | null;
  commentQ: string;
  /** Choice criteria (Sinhala v12, Tamil v0.5.1.5); null for 1–10 criteria. */
  choices: ChoiceRubric | null;
  issueTags: Record<string, { value: string; label: string }[]>;
  /** Criterion key whose boxes can record a letter part, and the parts. */
  partsKey: string | null;
  parts: { value: string; label: string }[];
  flags: { value: string; label: string }[];
  severity: Record<2 | 3, string>;
  /** When set, the scan hints show as icon chips (move mode / draw mode) instead of the hint sentence. */
  hints: { move: Hint[]; draw: Hint[] } | null;
  /**
   * Show the weak-region box tool (Move / draw toggle) on the scan. Default true. Off for Sinhala after the Dec 2026
   * pilot: readers found it confusing, it is optional, and boxes come from 2 annotators on a subset instead. Off for
   * Tamil too (11 Dec 2026), for the same reason.
   */
  boxTool?: boolean;
  /** The whole rubric on one screen in plain words, opened from a button above the scan; null or missing = no button. */
  overview?: RubricOverview | null;
  ui: FormUi;
}

/** A plain-words summary of every question and the answer scales (Sinhala, from the Dec 2026 pilot). */
export interface RubricOverview {
  button: string;
  title: string;
  intro: string;
  scalesTitle: string;
  rows: { code: string; label: string; line: string }[];
  scales: { title: string; items: { name: string; line: string }[] }[];
  note: string;
  close: string;
}

export interface FormUi {
  block: (n: number) => string;
  paragraph: (at: number, of: number) => string;
  help: string;
  blockChanged: ReactNode;
  /** Label of the Move / zoom tool button. */
  move: string;
  draw: string;
  showBoxes: string;
  hideBoxes: string;
  opacity: string;
  drawPrompt: string;
  hintDraw: string;
  hintMove: string;
  removedAll: string;
  removedOne: string;
  missing: string;
  /** Phones: the floating button that shows the scan in a panel at the bottom while the questions are on screen. */
  showScan: string;
  hideScan: string;
  /** Show every level with what it means (cards) or only the level names (one row); and the toggle between them. */
  meaningsShow: string;
  meaningsHide: string;
  /** A block of questions ("Part 1 of 3"). */
  partOf: (i: number, of: number) => string;
  /** Instructions dialog: where the problem table is now (above the questions). */
  problemsWhere: (title: string) => string;
  /** Progress line above the questions, e.g. "8 / 12 answered". */
  answered: (done: number, of: number) => string;
  weakTitle: string;
  weakHint: string;
  clearAll: string;
  severity: string;
  clearBox: string;
  optional: string;
  finish: string;
  next: string;
  helpTitle: string;
  /** Label of the button that switches the form to the other language (only shown when the script has an English view). */
  switchLang: string;
  start: string;
  lookFor: string;
  details: string;
  moreFlags: string;
  show: string;
  hide: string;
  layers: string;
  layersOpen: string;
  layersOpenTitle: string;
  layersFold: string;
  layersFoldTitle: string;
  noBoxes: string;
  allShow: string;
  allHide: string;
  layerShow: string;
  layerHide: string;
  noLayers: string;
  whatAbout: string;
  changeCriterion: string;
  issue: string;
  part: string;
  note: string;
  ok: string;
  /** Break prompt every few paragraphs: title, text (with the number rated so far), and its two buttons. */
  breakTitle: string;
  breakBody: (rated: number) => string;
  breakContinue: string;
  breakLater: string;
  /** Required break (lib/breaks.ts): title and text with the minutes, time left, and the line once it is over. */
  longBreakTitle: (minutes: number) => string;
  longBreakBody: (rated: number, minutes: number) => string;
  longBreakLeft: (time: string) => string;
  longBreakOver: string;
  /** The answers couldn't be sent (no connection, or the site was updated): try again. */
  sendFailed: string;
  /** Toast when unsent answers on this paragraph are brought back from this device. */
  draftRestored: string;
  /** "Save & continue later" in the page header, and its dialog. */
  saveExit: SaveExitText;
}

const SI: FormRubric = {
  showCodes: true,
  instructions: si.INSTRUCTIONS,
  helpGroups: null,
  hints: null,
  bandHowto: si.BAND_HOWTO,
  bandNames: si.BAND_NAMES,
  overall: si.OVERALL,
  legibility: si.LEGIBILITY,
  // Order: O, L, then A1–A8b.
  legibilityFirst: true,
  criteriaIntro: si.CRITERIA_INTRO,
  criterionText: (key) => {
    const c = si.criterionText(key);
    return c && { code: c.code, label: c.label, lookFor: c.lookFor, bands: null };
  },
  commentQ: si.COMMENT_Q,
  choices: {
    criterion: si.criterionText,
    options: (key) => {
      const c = si.criterionText(key);
      return c ? si.optionsFor(c) : [];
    },
    groups: [{ first: "a6a", keys: si.CRITERIA.filter((c) => c.group === "a6").map((c) => c.key), ...si.A6_GROUP }],
    worstFirst: false,
    // "Not applicable" removed from the Sinhala form (5 Dec 2026); ratings store an empty notApplicable list.
    na: null,
    // Copy-error and unscorable boxes removed from the Sinhala form (5 Dec 2026); ratings store both as false.
    copyError: null,
    unscorable: null,
    required: "(අනිවාර්යයි)",
    withinBand: si.WITHIN_BAND_HOWTO,
    problemTitle: "ගැටලුවක් අයත් වන්නේ කුමන නිර්ණායකයටද?",
    problemMap: si.PROBLEM_MAP,
    problemNote: si.PROBLEM_MAP_NOTE,
    tieBreaksTitle: "ඉක්මන් තීරණ",
    tieBreaks: si.TIE_BREAKS,
    guide: { ui: GUIDE_UI, get: siGuide },
    examples: () => null,
  },
  issueTags: si.ISSUE_TAGS,
  partsKey: "a1",
  parts: si.PARTS,
  flags: si.FLAGS,
  severity: si.SEVERITY,
  boxTool: false,
  overview: si.OVERVIEW,
  ui: {
    block: (n) => `පාඨය ${n}`,
    paragraph: (at, of) => `ඡේදය ${at} / ${of}`,
    help: "Help",
    blockChanged: (
      <>
        මෙතැන් සිට ඇත්තේ <b>වෙනත් පාඨයකි (පාඨය 2)</b>. එකම පාඨය විවිධ අය ලියූ ඡේද ඔබට පෙනේ.
      </>
    ),
    move: "Move",
    draw: "දුර්වල තැනක් සලකුණු කරන්න",
    showBoxes: "කොටු පෙන්වන්න",
    hideBoxes: "කොටු සඟවන්න",
    opacity: "කොටුවල පැහැදිලිකම",
    drawPrompt: "කුමක් ගැනද? තෝරා, රූපයේ දුර්වල තැන වටා කොටුවක් අඳින්න.",
    hintDraw: "Move තෝරා රූපය ඇදගෙන යන්න. Zoom කිරීමට +\u00a0/\u00a0− බොත්තම් හෝ ඇඟිලි දෙක භාවිත කරන්න.",
    hintMove: "Zoom කිරීමට +\u00a0/\u00a0− බොත්තම් හෝ ඇඟිලි දෙක භාවිත කරන්න; රූපය ඇදගෙන යා හැක.",
    removedAll: "කොටු සියල්ල ඉවත් කළා",
    removedOne: "කොටුව ඉවත් කළා",
    missing: "තවම පිළිතුරු නොදුන්: ",
    answered: (done, of) => `පිළිතුරු දුන්: ${done} / ${of}`,
    showScan: "Show scan",
    hideScan: "Hide scan",
    meaningsShow: "Show meanings",
    meaningsHide: "Names only",
    partOf: (i, of) => `කොටස ${i} / ${of}`,
    problemsWhere: () => "ගැටලුවක් අයත් වන්නේ කුමන නිර්ණායකයටදැයි විශ්වාස නැද්ද? ඉහළින් ඇති “Rubric” බොත්තම ඔබන්න.",
    weakTitle: "දුර්වල තැන්",
    weakHint: "— එකක් tap කර විස්තර තෝරන්න",
    clearAll: "Clear all",
    severity: "බරපතලකම",
    clearBox: "Clear box",
    optional: "(අනිවාර්ය නොවේ)",
    finish: "Finish",
    next: "Next",
    helpTitle: "ඇගයීමට පෙර කියවන්න",
    switchLang: "English",
    start: "Start",
    lookFor: "Guide",
    details: "Details",
    moreFlags: "+ වෙනත් ලකුණු (කියවිය නොහැකි අකුර, කපා හැරීම)",
    show: "Show",
    hide: "Hide",
    layers: "ස්ථර",
    layersOpen: "ස්ථර පෙන්වන්න",
    layersOpenTitle: "ස්ථර (layers) පෙන්වන්න",
    layersFold: "ස්ථර හකුළන්න",
    layersFoldTitle: "හකුළන්න (scan එක ලොකු කරන්න)",
    noBoxes: "කොටු නැත",
    allShow: "සියලු කොටු පෙන්වන්න",
    allHide: "සියලු කොටු සඟවන්න",
    layerShow: "මෙම ස්ථරය පෙන්වන්න",
    layerHide: "මෙම ස්ථරය සඟවන්න",
    noLayers: "කොටු තවම නැත. ඔබ අඳින කොටු මෙහි ස්ථර ලෙස පෙනේ.",
    whatAbout: "කුමක් ගැනද?",
    changeCriterion: "නිර්ණායකය වෙනස් කරන්න",
    issue: "ගැටලුව",
    part: "අකුරේ කොටස (අනිවාර්ය නොවේ)",
    note: "සටහන (අනිවාර්ය නොවේ)",
    ok: "හරි",
    breakTitle: "කෙටි විවේකයක් ගන්න",
    breakBody: (n) => `ඔබ මේ වන විට ඡේද ${n}ක් ඇගයුවා. නැවුම් ඇසකින් බැලීමට, ඉදිරියට යාමට පෙර මිනිත්තු 5–10ක විවේකයක් ගන්න. ඔබ ඉදිරිපත් කළ සියලු පිළිතුරු සුරැකී ඇත.`,
    breakContinue: "ඇගයීම දිගටම කරන්න",
    breakLater: "පසුව දිගටම කරන්නම්",
    // First draft: a native Sinhala reader must proofread these.
    longBreakTitle: (m) => `මිනිත්තු ${m}ක විවේකයක් ගන්න`,
    longBreakBody: (n, m) =>
      `ඔබ ඡේද ${n}ක් ඇගයුවා. ඔබේ ඇගයීම් නිවැරදිව තබා ගැනීමට, ඉදිරියට යාමට පෙර අවම වශයෙන් මිනිත්තු ${m}ක විවේකයක් ගන්න. ඔබ ඉදිරිපත් කළ සියලු පිළිතුරු සුරැකී ඇත; ඔබට මෙම පිටුව වසා පසුව නැවත පැමිණිය හැක.`,
    longBreakLeft: (t) => `ඉතිරි කාලය: ${t}`,
    longBreakOver: "විවේකය අවසන්. ඔබට දැන් ඇගයීම දිගටම කළ හැක.",
    sendFailed: "පිළිතුරු යැවීමට නොහැකි විය. ඔබේ පිළිතුරු සුරැකී ඇත; අන්තර්ජාල සම්බන්ධතාවය පරීක්ෂා කර නැවත උත්සාහ කරන්න. දිගටම සිදුවේ නම්, පිටුව refresh කරන්න.",
    draftRestored: "මෙම ඡේදයට ඔබ කලින් දුන් පිළිතුරු නැවත ලබා දුන්නා.",
    // First draft: a native Sinhala reader must proofread these.
    saveExit: {
      button: "Save and Continue Later",
      title: "ඔබේ ප්‍රගතිය සුරකා පිටවෙනවාද?",
      bodyLink:
        "ඔබ මෙතෙක් ඉදිරිපත් කළ සියලු පිළිතුරු සුරැකී ඇත. තිරයේ ඇති ඡේදයට දුන් පිළිතුරු මෙම බ්‍රවුසරයේ සුරැකේ. නැවත පැමිණීමට, මෙම උපාංගයේම එම සබැඳිය නැවත විවෘත කරන්න; ඔබ නැවැත්වූ ඡේදයෙන්ම ඉදිරියට යා හැක.",
      bodyAccount:
        "ඔබ මෙතෙක් ඉදිරිපත් කළ සියලු පිළිතුරු සුරැකී ඇත. තිරයේ ඇති ඡේදයට දුන් පිළිතුරු මෙම උපාංගයේ පමණක් සුරැකේ. නැවත ඇතුළු වූ විට, ඔබ නැවැත්වූ ඡේදයෙන්ම ඉදිරියට යා හැක.",
      keep: "ඇගයීම දිගටම කරන්න",
      exit: "සුරකා පිටවන්න",
    },
  },
};

/** The Tamil rater instructions, shortened and grouped so the help dialog reads at a glance (Tamil and English). */
const TA_HELP: (HelpGroup & { titleEn: string; pointsEn: string[] })[] = [
  {
    code: "1",
    color: "#64748b",
    title: "தொடங்கும் முன்",
    titleEn: "Before you start",
    points: [
      "முதலில் பந்தி முழுவதையும் பாருங்கள். தேவைப்பட்டால் பின்னர் பெரிதாக்கிப் பாருங்கள்.",
      "ஒவ்வொரு பந்தியையும் மதிப்பிட்ட பின்னரே அடுத்த பந்திக்குச் செல்ல முடியும்.",
    ],
    pointsEn: ["First, look at the entire paragraph. Zoom in afterwards if needed.", "Rate each paragraph before moving to the next. There is no option to skip."],
  },
  {
    code: "2",
    color: "#4f46e5",
    title: "ஒட்டுமொத்த அழகு",
    titleEn: "Overall aesthetics",
    points: [
      "பந்தியைச் சுமார் 10 வினாடிகள் பார்த்து, முதல் பார்வையில் எவ்வளவு அழகாகத் தோன்றுகிறது என்பதை மதிப்பிடுங்கள்.",
      "பின்னர் வழங்கிய மதிப்பெண்ணை மாற்ற வேண்டாம்.",
    ],
    pointsEn: ["Look at the paragraph for about 10 seconds and rate how beautiful it looks at first sight.", "Do not change your rating later."],
  },
  {
    code: "3",
    color: "#059669",
    title: "வாசிப்புத் தெளிவு",
    titleEn: "Legibility",
    points: [
      "கையெழுத்தின் அழகைக் கணக்கில் கொள்ளாமல், எழுதப்பட்டுள்ள எழுத்துகளையும் சொற்களையும் எவ்வளவு எளிதாக வாசிக்க முடிகிறது என்பதை மட்டும் மதிப்பிடுங்கள்.",
      "மூலப் பந்தி முன்பே தெரிந்திருப்பதாலேயே ஒரு எழுத்தைப் படிக்க முடிந்தால், அதைத் தெளிவாக எழுதப்பட்ட எழுத்தாகக் கருத வேண்டாம்.",
    ],
    pointsEn: [
      "Rate how easily you can read the handwriting as written, regardless of how beautiful it looks.",
      "If you can identify a letter only because you already know the passage, treat it as unclear when rating legibility.",
    ],
  },
  {
    code: "4",
    color: "#d97706",
    title: "மூன்று பிரிவுகள்",
    titleEn: "Three groups",
    points: [
      "மூன்று பிரிவுகளையும் இந்த வரிசையில் மதிப்பிடுங்கள்: எழுத்து வடிவம் → சொல், வரி அமைப்பு → பந்தியின் தோற்றம்.",
      "பெரும்பாலான கேள்விகளுக்கு ஐந்து மதிப்பீட்டு நிலைகளில் ஒன்றைத் தேர்ந்தெடுங்கள். சொல்லுக்குள்ளும் சொற்களுக்கிடையிலும் இடைவெளிக் குறைகள் காணப்படும் இடங்களை எண்ணி, அதற்கேற்ற நிலையைத் தேர்ந்தெடுங்கள்.",
      "ஒவ்வொரு குறையையும் அதற்குரிய அளவுகோலில் ஒருமுறை மட்டுமே கணக்கிடுங்கள்.",
    ],
    pointsEn: [
      "Rate the three groups in order: Letter form → Spacing and lines → Look of the paragraph.",
      "For most questions, choose one of five ratings. For spacing within and between words, count the problem areas and select the matching level.",
      "Count each problem only once, under the appropriate criterion.",
    ],
  },
  {
    code: "✕",
    color: "#dc2626",
    title: "குறையாகக் கருத வேண்டாதவை",
    titleEn: "What not to count as a fault",
    points: [
      "நகலெடுக்கும் போது எழுத்துகளோ குறிகளோ விடுபட்டிருந்தாலோ, கூடுதலாக எழுதப்பட்டிருந்தாலோ, வேறு எழுத்தாக எழுதப்பட்டிருந்தாலோ அதற்காகத் தனியாக மதிப்பெண்ணைக் குறைக்க வேண்டாம். இத்தகைய பிழைகளை ஆய்வுக் குழு தனியாகச் சரிபார்க்கும்.",
      "ஒரு சொல்லைத் தெளிவாகக் கோடிட்டு அடித்துவிட்டு மீண்டும் எழுதியிருந்தால், அதைக் குறையாகக் கருத வேண்டாம்.",
      "எழுத்துப்பிழை, சொல்லின் பொருள், பேனா நிறம், தாள், அலங்காரம் ஆகியவற்றை மதிப்பிட வேண்டாம். கிரந்த எழுத்துகளையும் பெரியவர்களின் இயல்பான கையெழுத்து வடிவங்களையும் ஏற்றுக்கொள்ளுங்கள்.",
    ],
    pointsEn: [
      "Do not assess copying accuracy. Missing, extra or substituted letters and signs are checked separately by the research team. Do not deduct points specifically for copying errors.",
      "A word neatly crossed out and rewritten is not considered a fault.",
      "Do not assess spelling, meaning, pen colour, paper or decoration. Accept Grantha letters and natural adult handwriting variations.",
    ],
  },
];

/** Tamil criteria in the choice form's shape (Tamil or English text). */
function taChoices(english: boolean): ChoiceRubric {
  return {
    criterion: (key) => {
      const c = ta.criterionText(key);
      return c && ta.asChoice(c, english);
    },
    options: (key) => {
      const c = ta.criterionText(key);
      return c ? ta.optionsFor(c, english) : [];
    },
    groups: ta.GROUPS.map((g) => ({
      first: g.first,
      keys: ta.CRITERIA.filter((c) => c.group === g.key).map((c) => c.key),
      code: "",
      label: english ? g.labelEn : g.label,
      question: english ? g.question : g.questionTa,
      lookFor: english ? g.lookFor : g.lookForTa,
    })),
    worstFirst: true,
    na: null,
    copyError: null,
    unscorable: null,
    required: english ? "(required)" : "(கட்டாயம்)",
    withinBand: english ? ta.WITHIN_BAND_HOWTO_EN : ta.WITHIN_BAND_HOWTO,
    problemTitle: english ? "Which criterion does a problem belong to?" : "எந்தக் குறை எந்த அளவுகோலுக்குரியது?",
    // Raters see the criterion's name (in the form's language) instead of its code.
    problemMap: (english ? ta.PROBLEM_MAP : ta.PROBLEM_MAP_TA).map((p) => {
      const c = ta.CRITERIA.find((x) => x.code === p.code);
      return { ...p, code: c ? (english ? c.labelEn : c.label) : p.code };
    }),
    problemNote: english ? ta.PROBLEM_MAP_NOTE : ta.PROBLEM_MAP_NOTE_TA,
    tieBreaksTitle: english ? "Quick tie-breaks" : "விரைவுத் தீர்வுகள்",
    // The side panel without guide data: it shows the full look-for text, the examples and the levels.
    guide: { ui: english ? TA_GUIDE_UI_EN : TA_GUIDE_UI, get: () => null },
    tieBreaks: english ? ta.TIE_BREAKS : ta.TIE_BREAKS_TA,
    examples: (key) => {
      const e = ta.EXAMPLES[key];
      if (!e) return null;
      const tone = { good: english ? "Stronger" : "சிறந்தது", mid: english ? "Middle" : "நடுத்தரம்", weak: english ? "Weaker" : "குறையுள்ளது" };
      return {
        title: english ? "Examples" : "உதாரணங்கள்",
        enlarge: english ? "Tap a picture to see it larger." : "பெரிதாகப் பார்க்கப் படத்தைத் தட்டுங்கள்.",
        intro: english ? e.introEn : e.intro,
        items: e.items.map((x) => {
          const label = (english ? x.labelEn : x.label) ?? null;
          const caption = (english ? x.captionEn : x.caption) ?? null;
          // O and L name their band (or how easy the writing is to read) on the badge instead of Stronger / Weaker.
          const name = (english ? x.tagEn : x.tag) ?? tone[x.tone];
          return x.small
            ? { src: x.src, tone: x.tone, tag: label ? `${name} · ${label}` : name, small: true, title: null, caption }
            : { src: x.src, tone: x.tone, tag: name, small: false, title: label, caption };
        }),
        note: english ? e.noteEn : e.note,
        more: (n) => (english ? `Show ${n} more examples` : `இன்னும் ${n} உதாரணங்களைக் காட்டு`),
      };
    },
  };
}

/** Section labels of the Tamil side panel (terms, how-to, stronger and weaker are Sinhala-only sections, unused here). */
const TA_GUIDE_UI: GuideUi = {
  terms: "சொற்களின் பொருள்",
  howTo: "எப்படி மதிப்பிடுவது",
  lookFor: "எதைக் கவனிக்க வேண்டும்",
  examples: "உதாரணங்கள்",
  stronger: "சிறந்தது",
  weaker: "குறையுள்ளது",
  options: "மதிப்பீட்டு நிலைகள்",
  zoom: "பெரிதாகப் பார்க்கப் படத்தைத் தட்டுங்கள்.",
  close: "மூடு",
};
const TA_GUIDE_UI_EN: GuideUi = {
  terms: "Word meanings",
  howTo: "How to rate",
  lookFor: "What to look for",
  examples: "Examples",
  stronger: "Stronger",
  weaker: "Weaker",
  options: "Rating levels",
  zoom: "Tap a picture to see it larger.",
  close: "Close",
};

/** Tamil criterion text for the form, in Tamil or English. */
const taCriterionText = (english: boolean) => (key: string) => {
  const c = ta.criterionText(key);
  return c && { code: c.code, label: english ? c.labelEn : c.label, lookFor: english ? c.lookFor : c.lookForTa, bands: null };
};

/** Tamil form wording is a first draft; a native Tamil reviewer must check it before the pilot. */
const TA: FormRubric = {
  showCodes: false,
  instructions: ta.INSTRUCTIONS,
  helpGroups: TA_HELP.map(({ code, color, title, points }) => ({ code, color, title, points })),
  hints: {
    move: [
      { icon: "zoom", text: "அளவை மாற்ற: +\u00a0/\u00a0− அல்லது இரு விரல்கள்" },
      { icon: "drag", text: "இழுத்து நகர்த்தவும்" },
    ],
    draw: [
      { icon: "draw", text: "இழுத்துப் பெட்டி வரையவும்" },
      { icon: "drag", text: "நகர்த்த, “நகர்த்து” பொத்தானைத் தட்டுங்கள்" },
      { icon: "zoom", text: "அளவை மாற்ற: +\u00a0/\u00a0− அல்லது இரு விரல்கள்" },
    ],
  },
  bandHowto: ta.BAND_HOWTO,
  bandNames: ta.BAND_NAMES,
  boxTool: false,
  overall: ta.OVERALL,
  legibility: ta.LEGIBILITY,
  legibilityFirst: true,
  criteriaIntro: ta.CRITERIA_INTRO,
  criterionText: taCriterionText(false),
  commentQ: ta.COMMENT_Q,
  choices: taChoices(false),
  issueTags: ta.ISSUE_TAGS,
  partsKey: null,
  parts: ta.PARTS,
  flags: ta.FLAGS,
  severity: ta.SEVERITY,
  ui: {
    block: (n) => `உரை ${n}`,
    paragraph: (at, of) => `பந்தி ${at} / ${of}`,
    help: "வழிமுறைகள்",
    blockChanged: (
      <>
        இங்கிருந்து <b>வேறு ஒரு உரை (உரை 2)</b> வருகிறது. ஒரே உரையைப் பலர் எழுதிய பந்திகளைக் காண்பீர்கள்.
      </>
    ),
    move: "நகர்த்து",
    draw: "குறைபாடுள்ள பகுதியைக் குறிக்கவும்",
    showBoxes: "பெட்டிகளைக் காட்டு",
    hideBoxes: "பெட்டிகளை மறை",
    opacity: "பெட்டிகளின் தெளிவு",
    drawPrompt: "எதைப் பற்றி? தேர்ந்தெடுத்து, படத்தில் குறைபாடுள்ள பகுதியைச் சுற்றி ஒரு பெட்டி வரையவும்.",
    hintDraw: "படத்தை நகர்த்த “நகர்த்து” பொத்தானைத் தேர்ந்தெடுங்கள். பெரிதாக்க +\u00a0/\u00a0− பொத்தான்களை அல்லது இரண்டு விரல்களைப் பயன்படுத்துங்கள்.",
    hintMove: "கட்டாயமில்லை. பெரிதாக்க +\u00a0/\u00a0− பொத்தான்களை அல்லது இரண்டு விரல்களைப் பயன்படுத்தவும்; படத்தை இழுத்து நகர்த்தலாம்.",
    removedAll: "எல்லாப் பெட்டிகளும் நீக்கப்பட்டன",
    removedOne: "பெட்டி நீக்கப்பட்டது",
    missing: "இன்னும் பதிலளிக்கவில்லை: ",
    answered: (done, of) => `பதிலளித்தவை: ${done} / ${of}`,
    showScan: "படத்தைக் காட்டு",
    hideScan: "படத்தை மறை",
    meaningsShow: "விளக்கங்களுடன் காட்டு",
    meaningsHide: "மதிப்பீட்டு நிலைப் பெயர்கள் மட்டும்",
    partOf: (i, of) => `பகுதி ${i} / ${of}`,
    problemsWhere: (t) => `ஒரு குறை எந்த அளவுகோலுக்கு உரியது என்று தெரியவில்லையா? கேள்விகளுக்கு மேலே உள்ள “${t}” என்பதைத் திறங்கள்.`,
    weakTitle: "குறைபாடுள்ள பகுதிகள்",
    weakHint: "— ஒன்றைத் தட்டி விவரங்களைத் தேர்ந்தெடுக்கவும்",
    clearAll: "எல்லாவற்றையும் நீக்கு",
    severity: "தீவிரம்",
    clearBox: "பெட்டியை நீக்கு",
    optional: "(கட்டாயமில்லை)",
    finish: "முடிக்கவும்",
    next: "அடுத்து",
    helpTitle: "மதிப்பிடுவதற்கு முன் படிக்கவும்",
    switchLang: "English",
    start: "சரி, தொடங்குவோம்",
    lookFor: "மேலதிக தகவல்",
    details: "விவரம்",
    moreFlags: "+ வேறு குறிகள் (வாசிக்க இயலாத எழுத்து, நகல் பிழை)",
    show: "காட்டு",
    hide: "மறை",
    layers: "அடுக்குகள்",
    layersOpen: "அடுக்குகளைக் காட்டு",
    layersOpenTitle: "அடுக்குகளை (layers) காட்டு",
    layersFold: "அடுக்குகளைச் சுருக்கு",
    layersFoldTitle: "சுருக்கு (படத்தைப் பெரிதாக்க)",
    noBoxes: "பெட்டிகள் இல்லை",
    allShow: "எல்லாப் பெட்டிகளையும் காட்டு",
    allHide: "எல்லாப் பெட்டிகளையும் மறை",
    layerShow: "இந்த அடுக்கைக் காட்டு",
    layerHide: "இந்த அடுக்கை மறை",
    noLayers: "இன்னும் பெட்டிகள் இல்லை. நீங்கள் வரையும் பெட்டிகள் இங்கே அடுக்குகளாகத் தோன்றும்.",
    whatAbout: "எதைப் பற்றி?",
    changeCriterion: "அளவுகோலை மாற்று",
    issue: "குறைபாடு",
    part: "எழுத்தின் பகுதி (கட்டாயமில்லை)",
    note: "குறிப்பு (கட்டாயமில்லை)",
    ok: "சரி",
    breakTitle: "சிறிது ஓய்வு எடுங்கள்",
    breakBody: (n) => `நீங்கள் இதுவரை ${n} பந்திகளை மதிப்பிட்டுள்ளீர்கள். கண்களுக்கு ஓய்வு தர, தொடர்வதற்கு முன் 5–10 நிமிடங்கள் இடைவேளை எடுங்கள். நீங்கள் சமர்ப்பித்த பதில்கள் அனைத்தும் சேமிக்கப்பட்டுள்ளன.`,
    breakContinue: "மதிப்பீட்டைத் தொடருங்கள்",
    breakLater: "பின்னர் தொடர்கிறேன்",
    // First draft: a native Tamil reader must proofread these.
    longBreakTitle: (m) => `${m} நிமிட ஓய்வு எடுங்கள்`,
    longBreakBody: (n, m) =>
      `நீங்கள் ${n} பந்திகளை மதிப்பிட்டுள்ளீர்கள். உங்கள் மதிப்பீடுகள் துல்லியமாக இருக்க, தொடர்வதற்கு முன் குறைந்தது ${m} நிமிடங்கள் ஓய்வு எடுங்கள். நீங்கள் சமர்ப்பித்த பதில்கள் அனைத்தும் சேமிக்கப்பட்டுள்ளன; இந்தப் பக்கத்தை மூடிவிட்டுப் பின்னர் திரும்பி வரலாம்.`,
    longBreakLeft: (t) => `மீதமுள்ள நேரம்: ${t}`,
    longBreakOver: "ஓய்வு முடிந்தது. இப்போது மதிப்பீட்டைத் தொடரலாம்.",
    sendFailed: "பதில்களை அனுப்ப முடியவில்லை. உங்கள் பதில்கள் சேமிக்கப்பட்டுள்ளன; இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள். தொடர்ந்து நடந்தால், பக்கத்தை refresh செய்யுங்கள்.",
    draftRestored: "இந்தப் பந்திக்கு நீங்கள் முன்பு அளித்த பதில்கள் மீட்டெடுக்கப்பட்டன.",
    // First draft: a native Tamil reader must proofread these.
    saveExit: {
      button: "சேமித்துப் பின்னர் தொடர்க",
      title: "முன்னேற்றத்தைச் சேமித்து வெளியேற வேண்டுமா?",
      bodyLink:
        "இதுவரை நீங்கள் சமர்ப்பித்த பதில்கள் அனைத்தும் சேமிக்கப்பட்டுள்ளன. திரையிலுள்ள பந்திக்கு அளித்த பதில்கள் இந்த உலாவியில் சேமிக்கப்படும். மீண்டும் தொடர, இதே சாதனத்தில் அதே இணைப்பைத் திறவுங்கள்; நீங்கள் நிறுத்திய பந்தியிலிருந்தே தொடரலாம்.",
      bodyAccount:
        "இதுவரை நீங்கள் சமர்ப்பித்த பதில்கள் அனைத்தும் சேமிக்கப்பட்டுள்ளன. திரையிலுள்ள பந்திக்கு அளித்த பதில்கள் இந்தச் சாதனத்தில் மட்டும் சேமிக்கப்படும். மீண்டும் உள்நுழைந்ததும், நீங்கள் நிறுத்திய பந்தியிலிருந்தே தொடரலாம்.",
      keep: "மதிப்பீட்டைத் தொடருங்கள்",
      exit: "சேமித்து வெளியேறு",
    },
  },
};

/** The Tamil form in English, for raters who switch language. Codes, colours and stored values are the same as TA. */
const TA_EN: FormRubric = {
  ...TA,
  helpGroups: TA_HELP.map(({ code, color, titleEn, pointsEn }) => ({ code, color, title: titleEn, points: pointsEn })),
  hints: {
    move: [
      { icon: "zoom", text: "Zoom: +\u00a0/\u00a0− or pinch" },
      { icon: "drag", text: "Drag to move" },
    ],
    draw: [
      { icon: "draw", text: "Drag to draw a box" },
      { icon: "drag", text: "To move, tap Move" },
      { icon: "zoom", text: "Zoom: +\u00a0/\u00a0− or pinch" },
    ],
  },
  bandHowto: ta.BAND_HOWTO_EN,
  bandNames: ta.BAND_NAMES_EN,
  overall: ta.OVERALL_EN,
  legibility: ta.LEGIBILITY_EN,
  criteriaIntro: ta.CRITERIA_INTRO_EN,
  criterionText: taCriterionText(true),
  commentQ: ta.COMMENT_Q_EN,
  choices: taChoices(true),
  issueTags: ta.ISSUE_TAGS_EN,
  flags: ta.FLAGS_EN,
  severity: ta.SEVERITY_EN,
  ui: {
    block: (n) => `Text ${n}`,
    paragraph: (at, of) => `Paragraph ${at} / ${of}`,
    help: "Instructions",
    blockChanged: (
      <>
        From here on it is <b>a different text (text 2)</b>. You will see the same text written by different people.
      </>
    ),
    move: "Move",
    draw: "Mark a weak area",
    showBoxes: "Show boxes",
    hideBoxes: "Hide boxes",
    opacity: "Box visibility",
    drawPrompt: "About what? Choose, then draw a box around the weak area on the scan.",
    hintDraw: "Choose Move to drag the scan. Zoom with the +\u00a0/\u00a0− buttons or two fingers.",
    hintMove: "Optional. Zoom with the +\u00a0/\u00a0− buttons or two fingers; you can drag the scan.",
    removedAll: "All boxes removed",
    removedOne: "Box removed",
    missing: "Not answered yet: ",
    answered: (done, of) => `${done} / ${of} answered`,
    showScan: "Show scan",
    hideScan: "Hide scan",
    meaningsShow: "Show what each level means",
    meaningsHide: "Show level names only",
    partOf: (i, of) => `Part ${i} of ${of}`,
    problemsWhere: (t) => `Not sure which criterion a problem belongs to? Open “${t}” above the questions.`,
    weakTitle: "Weak areas",
    weakHint: "— tap one to choose details",
    clearAll: "Clear all",
    severity: "Severity",
    clearBox: "Clear box",
    optional: "(optional)",
    finish: "Finish",
    next: "Next",
    helpTitle: "Read before rating",
    switchLang: "தமிழ்",
    start: "OK, let’s start",
    lookFor: "More info",
    details: "Details",
    moreFlags: "+ Other marks (illegible letter, copying error)",
    show: "Show",
    hide: "Hide",
    layers: "Layers",
    layersOpen: "Show layers",
    layersOpenTitle: "Show layers",
    layersFold: "Fold layers",
    layersFoldTitle: "Fold (make the scan bigger)",
    noBoxes: "no boxes",
    allShow: "Show all boxes",
    allHide: "Hide all boxes",
    layerShow: "Show this layer",
    layerHide: "Hide this layer",
    noLayers: "No boxes yet. The boxes you draw appear here as layers.",
    whatAbout: "About what?",
    changeCriterion: "Change criterion",
    issue: "Issue",
    part: "Letter part (optional)",
    note: "Note (optional)",
    ok: "OK",
    breakTitle: "Time for a short break",
    breakBody: (n) => `You have rated ${n} paragraphs so far. Rest your eyes for 5–10 minutes before going on. Everything you submitted is saved.`,
    breakContinue: "Keep rating",
    breakLater: "Continue later",
    longBreakTitle: (m) => `Take a ${m}-minute break`,
    longBreakBody: (n, m) =>
      `You have rated ${n} paragraphs. To keep your ratings reliable, rest for at least ${m} minutes before going on. Everything you submitted is saved; you can close this page and come back.`,
    longBreakLeft: (t) => `Time left: ${t}`,
    longBreakOver: "Your break is over. You can keep rating now.",
    sendFailed: "Your answers couldn't be sent. They are kept on this device; check your connection and try again. If it keeps happening, refresh the page.",
    draftRestored: "Your earlier answers on this paragraph were brought back.",
    saveExit: SAVE_EXIT_EN,
  },
};

export const formRubric = (script: Script): FormRubric => (script === "ta" ? TA : SI);

/** The form in English, for scripts that have one (Tamil); null hides the language switch. */
export const formRubricEnglish = (script: Script): FormRubric | null => (script === "ta" ? TA_EN : null);
