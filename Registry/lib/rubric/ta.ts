/**
 * Rubric for Tamil Script v0.5.1.5 (27 Nov 2026, revised after the expert review with Prof. D. Udaya Kumar), rater-facing text.
 * Each paragraph gets 12 answers: H1 and L1 on 1–10; C1, C2, C3, C8, C6, D1, D2 one of five levels; C4 and C5 one of four;
 * C7 the number of lines and of affected line gaps, which the form turns into one of four levels.
 * Tamil text is taken from the rubric document. Where the document gives a passage only in English (most "what to judge"
 * text, several questions, the problem table), it is kept in English; a native Tamil reviewer should check the wording.
 * Codes (H1, L1, C1–C8, D1, D2) and stored values stay in English so exports line up with the rubric document. Raters
 * never see the codes: the form shows criterion names, and the text below refers to criteria by name.
 * INSTRUCTIONS keeps the rubric's own wording with codes; the form shows the help groups instead.
 */
import type { Bands, ScoreQuestion, SiCriterion } from "./si";

export const RUBRIC_DOC_VERSION = "0.5.1.5";
/**
 * Stored on studies, criteria and ratings. Earlier Tamil ratings (v0.3: C1–C8 each 1–10) carry 1. v0.5.1.5 changes the
 * answers (levels and counts instead of 1–10, plus D1 and D2), so it is stored as 5.
 */
export const RUBRIC_VERSION = 5;

/** Five bands, best first: 9–10, 7–8, 5–6, 3–4, 1–2 (H1 and L1). */
export const BAND_NAMES: Bands = ["மிகச் சிறப்பு", "சிறப்பு", "நடுத்தரம்", "மேம்பாடு தேவை", "அதிக மேம்பாடு தேவை"];
export const BAND_NAMES_EN: Bands = ["Excellent", "Good", "Average", "Weak", "Very weak"];

/** Level criteria: five options, best first. Stored as 5 (Excellent) … 1 (Very weak), as for Sinhala. */
export const LEVEL_NAMES = BAND_NAMES;
export const LEVEL_NAMES_EN = BAND_NAMES_EN;

/** Count criteria (C4, C5) and C7: four levels. Stored as the level number 0–3, as on the answer sheet. */
export const COUNT_NAMES = ["இல்லை", "அரிதாக", "சில இடங்களில்", "பல இடங்களில்"] as const;
export const COUNT_NAMES_EN = ["None", "Rare", "Some", "Many"] as const;

/** The three criterion groups, in the order they are rated. */
export type TaGroup = "letter" | "layout" | "design";

export interface TaCriterion {
  /** Matches Criterion.key and the key in Rating.criterionScores (c1 … c8, d1, d2). */
  key: string;
  code: string;
  labelEn: string;
  label: string;
  group: TaGroup;
  /** level: five options; count: four options; lineGaps: the rater writes lines and affected gaps (C7). */
  kind: "level" | "count" | "lineGaps";
  /** The test question; `question` is Tamil where the rubric gives it, otherwise English. */
  question: string;
  questionEn: string;
  /** "What to judge" (English in the rubric). */
  lookFor: string;
  /** What the criterion does not judge, and where that goes. */
  notJudged: string;
  /** Option descriptions, best first (Tamil and English). */
  options: string[];
  optionsEn: string[];
}

const COUNT_PLACES = ["குறை இல்லை.", "1–2 இடங்களில்.", "3–5 இடங்களில்.", "6 அல்லது அதற்கு மேற்பட்ட இடங்களில்."];
const COUNT_PLACES_EN = ["No problem.", "1–2 places.", "3–5 places.", "6 or more places."];

/** Display order: letter legibility (C1, C2, C3, C8), readability (C4–C7), visual design (D1, D2). */
export const CRITERIA: TaCriterion[] = [
  {
    key: "c1",
    code: "C1",
    labelEn: "Letter formation and components",
    label: "எழுத்து வடிவமும் உறுப்புகளும்",
    group: "letter",
    kind: "level",
    question: "Is every letter complete and clearly its own shape?",
    questionEn: "Is every letter complete and clearly its own shape?",
    lookFor:
      "Whether each letter has its conventional parts and balanced curves, loops and openings, using accepted adult forms rather than a printed font. Look for: a small end stroke or curve left out (for example in க, ச, த); a squeezed or distorted loop that makes the letter look like another (ண → ன, ல → வ, ழ → ம; the arrow shows a possible misreading, not an equivalence); an extra line or curve (for example in ம).",
    notJudged:
      "Not judged here: sign placement (Pulli and vowel signs), size (Letter size and proportion), stroke tidiness (Stroke neatness), a letter written correctly but in different ways (Consistency of style) or whether a letter can be read (Legibility). A different letter written correctly is not rated; the team checks copying.",
    options: [
      "எழுத்துகளின் உறுப்புகள் முழுமையாக உள்ளன; அவற்றின் வடிவங்கள் பந்தி முழுவதும் சீராகவும் முறையாகவும் அமைந்துள்ளன.",
      "எழுத்துகளின் உறுப்புகளும் வடிவங்களும் பெரும்பாலும் சீராக உள்ளன; சில எழுத்துகளில் மட்டும் சிறிய வடிவக் குறைபாடுகள் காணப்படுகின்றன.",
      "பல எழுத்துகள் சீராக அமைந்திருந்தாலும், எழுத்து வடிவங்களிலும் உறுப்புகளின் அமைப்பிலும் அடிக்கடி சீரற்ற தன்மை காணப்படுகிறது.",
      "பல எழுத்துகளின் வடிவங்கள் சிதைந்துள்ளன அல்லது சில உறுப்புகள் விடுபட்டுள்ளன; சில எழுத்துகள் வேறு எழுத்துகளைப் போலத் தோன்றுகின்றன.",
      "பந்தியின் பெரும்பகுதியில் எழுத்துகளின் வடிவங்கள் பெரிதும் சிதைந்து காணப்படுகின்றன; அவற்றின் உறுப்புகளும் பெரும்பாலும் முறையாக அமைந்திருக்கவில்லை.",
    ],
    optionsEn: [
      "Letter components are complete, and their forms are consistently well formed throughout the paragraph.",
      "Letter forms are mostly well formed, with a few minor irregularities.",
      "Well-formed letters coexist with recurring irregularities in shapes and components.",
      "Many letter forms are distorted or have missing components; some resemble other letters.",
      "Severe distortion of letter forms and components dominates the paragraph.",
    ],
  },
  {
    key: "c2",
    code: "C2",
    labelEn: "Pulli and vowel signs on consonants",
    label: "புள்ளி மற்றும் உயிர்க்குறிகளின் அமைவு",
    group: "letter",
    kind: "level",
    question:
      "புள்ளியும் உயிர்க்குறிகளும் உரிய இடங்களில் அமைந்து, அவை எந்த மெய்யெழுத்துக்குரியவை என்பது தெளிவாகத் தெரிகிறதா? இருபகுதிகளைக் கொண்ட உயிர்க்குறிகளின் பகுதிகள் ஒரே மெய்யெழுத்துடன் தொடர்புடையவையாகத் தோன்றுகின்றனவா?",
    questionEn:
      "Are the pulli and vowel signs correctly positioned and visually associated with their respective consonants, including the components of split vowel signs?",
    lookFor:
      "The placement and visual grouping of each புள்ளி or vowel sign with its own consonant, including both parts of two-part signs. A sign need not touch its consonant. Look for: the புள்ளி as a solid dot just above the middle of its consonant, not hollow, touching or drifting; both parts of கொ, கோ and கௌ close to their consonant; the கொம்பு of கெ not nearer the previous letter; the signs of கி, கீ, கு, கூ, சு, சூ written in that consonant's own form.",
    notJudged:
      "A missing or extra mark is not rated here; the team checks copying separately. A sign touching the next line belongs to Line spacing. How long or large a sign is relative to its consonant belongs to Letter size and proportion.",
    options: [
      "புள்ளிகளும் உயிர்க்குறிகளும் உரிய இடத்தில் உள்ளன; தொடர்பு தெளிவாக உள்ளது.",
      "குறிகளின் அமைவு பெரும்பாலும் சீராக உள்ளது; சில சிறிய இடமாற்றங்கள் உள்ளன.",
      "சில குறிகள் இடத்தில் சீரின்றி உள்ளன; பெரும்பாலும் தொடர்பு தெரிகிறது.",
      "பல குறிகள் மிக நெருக்கமாக அல்லது விலகி உள்ளன; அடுத்த எழுத்துடன் குழப்பம் ஏற்படுகிறது.",
      "புள்ளி மற்றும் உயிர்க்குறிகளின் அமைவு பந்தி முழுவதும் பெரிதும் சீர்குலைந்துள்ளது.",
    ],
    optionsEn: [
      "Signs are correctly positioned and consistently associated with their respective consonants.",
      "Association is clear, with a few minor placement variations.",
      "Recurring placement variations occur; most associations remain apparent.",
      "Many marks crowd or drift from their consonants, creating competing associations.",
      "Severely disrupted mark placement or association dominates.",
    ],
  },
  {
    key: "c3",
    code: "C3",
    labelEn: "Letter size and proportion",
    label: "எழுத்துகளின் அளவும் வடிவ விகிதமும்",
    group: "letter",
    kind: "level",
    question: "Is the letter body a steady height, with tails, curls and signs such as the கொம்பு, அரவு and புள்ளி in proportion to it?",
    questionEn: "Is the letter body a steady height, with tails, curls and signs such as the கொம்பு, அரவு and புள்ளி in proportion to it?",
    lookFor:
      "Only size and proportion: the height of letter bodies, and the size of each extension or sign relative to its own consonant. Compare similar letter bodies across the paragraph, and the balance between each body and its own extensions: the tails of கு, கூ, the curl of கீ, and signs such as the கொம்பு of கெ and the அரவு of கா relative to their consonant, and the size of a புள்ளி. Small or large writing overall is fine, and Tamil letters naturally differ in width and height; school four-line proportions inform anatomy but are not an adult size target.",
    notJudged: "Not judged here: sign placement (Pulli and vowel signs), where a letter sits on the line (Line alignment) or the shape inside a letter (Letter formation).",
    options: [
      "ஒத்த எழுத்துகளின் அளவு சீராக உள்ளது; உடற்பகுதியும் நீட்சிகளும் சமநிலையில் உள்ளன.",
      "அளவும் விகிதமும் பெரும்பாலும் சீராக உள்ளன; சிறிய மாற்றங்கள் மட்டும் உள்ளன.",
      "அளவும் விகிதமும் சில இடங்களில் மீண்டும் மீண்டும் மாறுகின்றன.",
      "பல சொற்களில் எழுத்தளவு திடீரென மாறுகிறது; நீட்சிகளின் அளவும் சீராக இல்லை.",
      "பந்தி முழுவதும் எழுத்தளவும் விகிதமும் பெரிதும் மாறுபடுகின்றன.",
    ],
    optionsEn: [
      "Comparable bodies are consistent; extensions remain proportionate.",
      "Size and proportions are mostly steady, with minor variation.",
      "Recurring body-size or proportion changes interrupt consistency.",
      "Frequent size jumps or disproportionate extensions disrupt many words.",
      "Large, pervasive size and proportion changes dominate.",
    ],
  },
  {
    key: "c8",
    code: "C8",
    labelEn: "Stroke neatness and control",
    label: "எழுத்துக் கீற்றுகளின் நேர்த்தியும் தூய்மையும்",
    group: "letter",
    kind: "level",
    question: "How steady and clean are the strokes?",
    questionEn: "How steady and clean are the strokes?",
    lookFor:
      "Whether strokes are steady and clean: a letter written over itself instead of being written once; shaky or wobbly lines; retraced or doubled strokes; tails and hooks that overshoot where they should stop; blots and stray marks. A mistake crossed out cleanly with a line is not a fault; a word scribbled over until it becomes a blot is. Do not judge pen colour or scanner shading.",
    notJudged:
      "A whole stretch that looks darker or fainter belongs to Paragraph texture. The letter's shape is not judged here (Letter formation); rate Letter formation down too only if an overwritten letter ends with the wrong shape.",
    options: [
      "கோடுகள் சீராகவும் தெளிவாகவும் உள்ளன; மேல் எழுதுதலோ தேவையற்ற குறிகளோ இல்லை.",
      "கோடுகள் பெரும்பாலும் சீராக உள்ளன; ஓரிரு எழுத்துகளில் மட்டும் மேல் எழுதுதல் அல்லது சிறிய நடுக்கம் உள்ளது.",
      "சில இடங்களில் நடுங்கும் கோடுகள் அல்லது மேல் எழுதுதல் காணப்படுகின்றன; ஆனாலும் பந்தி ஒழுங்காகத் தோன்றுகிறது.",
      "பல இடங்களில் மேல் எழுதுதல், கறைகள் அல்லது கட்டுப்பாடற்ற கோடுகள் உள்ளன.",
      "பந்தி முழுவதும் கோடுகள் கட்டுப்பாடின்றியும் மேல் எழுதுதல் நிறைந்தும் உள்ளன.",
    ],
    optionsEn: [
      "Strokes are steady and clean throughout, with no overwriting or stray marks.",
      "Strokes are mostly steady, with one or two overwritten letters or small wobbles.",
      "Recurring shaky strokes or overwritten letters, but the paragraph still looks orderly.",
      "Frequent overwriting, blots or uncontrolled strokes make the paragraph look untidy.",
      "Uncontrolled and overwritten strokes dominate the paragraph.",
    ],
  },
  {
    key: "c4",
    code: "C4",
    labelEn: "Spacing within words",
    label: "சொல்லினுள் எழுத்துகளுக்கிடையிலான இடைவெளி",
    group: "layout",
    kind: "count",
    question: "Inside words, are letters evenly spaced, without touching or false splits?",
    questionEn: "Inside words, are letters evenly spaced, without touching or false splits?",
    lookFor:
      "Judge against the writer's own spacing rhythm, not an ideal gap: a problem is a place that clearly breaks that rhythm. Count only problems clearly visible at normal viewing size, across the whole paragraph. One problem place is: two letters that touch or chain (Tamil letters are written separately); two letters crowded so close that they read as one unit; or a gap so wide that one word looks split.",
    notJudged: "Treat a consonant and its signs as one unit; space inside that unit belongs to Pulli and vowel signs.",
    options: COUNT_PLACES,
    optionsEn: COUNT_PLACES_EN,
  },
  {
    key: "c5",
    code: "C5",
    labelEn: "Spacing between words",
    label: "சொற்களுக்கிடையிலான இடைவெளி",
    group: "layout",
    kind: "count",
    question: "Are word gaps steady and clearly wider than the gaps inside words?",
    questionEn: "Are word gaps steady and clearly wider than the gaps inside words?",
    lookFor:
      "Whether word gaps form a steady rhythm and stay clearly wider than the gaps inside words. One problem place is: two words that run together (the gap is no wider than the gaps between letters), or a word gap much wider than the writer's other word gaps.",
    notJudged: "There is no fixed millimetre gap; ignore the natural space next to punctuation.",
    options: COUNT_PLACES,
    optionsEn: COUNT_PLACES_EN,
  },
  {
    key: "c6",
    code: "C6",
    labelEn: "Line alignment and orientation",
    label: "வரிகளின் ஒழுங்கும் எழுத்துச் சாய்வின் நிலைத்தன்மையும்",
    group: "layout",
    kind: "level",
    question: "Do letters sit on a steady line, with straight lines and a steady slant?",
    questionEn: "Do letters sit on a steady line, with straight lines and a steady slant?",
    lookFor:
      "Drift in the line of letter bodies, and changes in letter orientation. Look for: letter bodies bouncing above or dropping below the line; lines that rise, fall or wave across the unruled page; slant that changes from word to word, or mixes left and right lean. Ignore natural tails and upper extensions when estimating the body line. Tamil is traditionally written upright, but a steady mild slant in any direction is not penalised.",
    notJudged: "Not judged here: letter size (Letter size and proportion) or line gaps (Line spacing).",
    options: [
      "வரிகள் சீராகச் செல்கின்றன; எழுத்துகளின் சாய்வும் நிலையாக உள்ளது.",
      "சிறிய ஏற்ற இறக்கங்கள் இருந்தாலும் வரி ஒழுங்கும் சாய்வும் பெரும்பாலும் சீராக உள்ளன.",
      "சில வரிகளில் ஏற்ற இறக்கங்களும் சாய்வு மாற்றங்களும் மீண்டும் காணப்படுகின்றன.",
      "பல வரிகளில் எழுத்துகள் மேல்கீழாக நகர்கின்றன அல்லது சாய்வு அடிக்கடி மாறுகிறது.",
      "பந்தி முழுவதும் வரிகளின் போக்கும் எழுத்துச் சாய்வும் பெரிதும் சீர்குலைந்துள்ளன.",
    ],
    optionsEn: [
      "Body lines are steady and letter orientation remains consistent.",
      "Small drifts occur, but alignment and orientation are mostly steady.",
      "Recurring drift or orientation shifts interrupt several line segments.",
      "Frequent body-line drift or orientation changes disrupt many segments.",
      "Severe drift or unstable orientation dominates across lines.",
    ],
  },
  {
    key: "c7",
    code: "C7",
    labelEn: "Line spacing and paragraph layout",
    label: "வரி இடைவெளியும் பந்தி அமைப்பும்",
    group: "layout",
    kind: "lineGaps",
    question: "Are the lines clearly and evenly separated, with steady line starts?",
    questionEn: "Are the lines clearly and evenly separated, with steady line starts?",
    lookFor:
      "Count the line gaps (the spaces between neighbouring lines) that show a problem: the tails of கு, கூ, the curl of கீ or a sign from one line touching the next line; two lines squeezed together; a gap clearly wider or narrower than the writer's other line gaps; or a line whose start drifts clearly in or out, or that is crushed against the edge of the writing area. A ragged right edge and a short last line are normal. A problem between two lines is counted on that gap; a problem that belongs to one line is counted on the gap above it (for the first line, the gap below). Count each gap once, even if it has several problems.",
    notJudged: "A sign displaced from its own consonant belongs to Pulli and vowel signs; the same sign colliding with the next line is counted here.",
    options: [
      "எல்லா வரிகளும் தெளிவாகவும் சீராகவும் பிரிந்துள்ளன.",
      "வரி இடைவெளிகளில் மூன்றில் ஒரு பங்கு வரை பாதிக்கப்பட்டுள்ளன.",
      "மூன்றில் ஒரு பங்குக்கு மேல், மூன்றில் இரண்டு பங்கு வரை பாதிக்கப்பட்டுள்ளன.",
      "மூன்றில் இரண்டு பங்குக்கு மேல் பாதிக்கப்பட்டுள்ளன.",
    ],
    optionsEn: [
      "All lines clearly and evenly separated, with steady line starts.",
      "Up to a third of the line gaps are affected.",
      "More than a third, up to two thirds, of the line gaps are affected.",
      "More than two thirds of the line gaps are affected.",
    ],
  },
  {
    key: "d1",
    code: "D1",
    labelEn: "Paragraph texture and tone",
    label: "பந்தியின் எழுத்து அடர்த்திச் சீர்மை",
    group: "design",
    kind: "level",
    question: "பந்தி முழுவதும் எழுத்துகளின் அடர்த்தி (கருமை) சீராகத் தெரிகிறதா?",
    questionEn: "Does the writing look evenly dark across the paragraph, without heavy or faint patches?",
    lookFor:
      "Judge the whole paragraph from arm's length, before looking at single letters. The texture (or colour) of a block of text is the overall balance of dark strokes and white space. Look for: words or lines that look clearly darker because of heavy pressure or thick strokes; stretches that look faint or thin; crowded patches that look dense next to open patches. Judge evenness, not darkness: a light, even paragraph and a dark, even paragraph can both be Excellent.",
    notJudged:
      "A single overwritten letter belongs to Stroke neatness; spacing problems are counted under the spacing criteria (within words, between words, line spacing) and only count here when they make the paragraph look patchy as a whole. Ink colour is not rated.",
    options: [
      "பந்தி முழுவதும் எழுத்தின் அடர்த்தி சீராக உள்ளது; கருமையான அல்லது வெளிறிய பகுதிகள் இல்லை.",
      "அடர்த்தி பெரும்பாலும் சீராக உள்ளது; ஓரிரு இடங்களில் மட்டும் சிறிய மாற்றம் உள்ளது.",
      "சில சொற்கள் அல்லது வரிகள் அருகிலுள்ளவற்றைவிடக் கருமையாக அல்லது வெளிறியதாகத் தெரிகின்றன.",
      "பல பகுதிகளில் அடர்த்தி மாறுவதால் பந்தி திட்டுத்திட்டாகத் தெரிகிறது.",
      "பந்தி முழுவதும் அடர்த்தி பெரிதும் மாறுபடுகிறது.",
    ],
    optionsEn: [
      "The paragraph has an even tone throughout; no patch stands out as darker or fainter.",
      "Tone is mostly even, with one or two small darker or fainter spots.",
      "Several words or lines look noticeably darker, fainter or denser than their neighbours.",
      "Tone changes in many places, so the paragraph looks patchy.",
      "Strongly uneven tone dominates the paragraph.",
    ],
  },
  {
    key: "d2",
    code: "D2",
    labelEn: "Consistency of style",
    label: "எழுத்து நடையின் ஒருமைப்பாடு",
    group: "design",
    kind: "level",
    question: "ஒரே எழுத்து எல்லா இடங்களிலும் ஒரே முறையில் எழுதப்பட்டுள்ளதா?",
    questionEn: "Is the same letter written the same way each time, with the same kind of stroke ends throughout?",
    lookFor:
      "Whether the paragraph looks like the work of one steady hand. Look for: the same letter written in two or more different ways (for example து sometimes with and sometimes without its lower bowl); loops present in some letters and missing in others of the same kind; stroke starts and ends that change style (hooked, blunt, flicked) without reason. Either form of a letter is accepted; switching between forms is what this criterion notices. Compare letters inside this paragraph only.",
    notJudged: "A letter that is wrong belongs to Letter formation; a letter that changes size to Letter size and proportion; a changing slant to Line alignment.",
    options: [
      "ஒரே எழுத்து எல்லா இடங்களிலும் ஒரே முறையில் எழுதப்பட்டுள்ளது; கோடுகளின் தொடக்கமும் முடிவும் ஒரே பாணியில் உள்ளன.",
      "நடை பெரும்பாலும் ஒரே மாதிரி உள்ளது; சில எழுத்துகளில் மட்டும் சிறிய மாற்றம் உள்ளது.",
      "சில எழுத்துகள் இடத்துக்கு இடம் வேறு வேறு முறையில் எழுதப்பட்டுள்ளன.",
      "பல எழுத்துகளின் வடிவமும் கோட்டு முடிவுகளும் அடிக்கடி மாறுகின்றன.",
      "பந்தி முழுவதும் நடை ஒருமைப்பாடின்றிக் காணப்படுகிறது.",
    ],
    optionsEn: [
      "Each letter is written the same way every time; stroke starts and ends share one style.",
      "Style is mostly the same, with small changes in a few letters.",
      "Several letters are written in different ways in different places.",
      "Letter forms and stroke ends change often; the paragraph looks uneven in style.",
      "No consistent style across the paragraph.",
    ],
  },
];

export const criterionText = (key: string) => CRITERIA.find((c) => c.key === key) ?? null;

/** Group headings, shown above the first criterion of each group. */
export const GROUPS: { key: TaGroup; first: string; label: string; labelEn: string; question: string; lookFor: string }[] = [
  {
    key: "letter",
    first: "c1",
    label: "எழுத்து நிலை",
    labelEn: "Letter legibility",
    question: "Is each letter well made?",
    lookFor: "These four criteria look at single letters. They carry most of the Tamil letter-form knowledge.",
  },
  {
    key: "layout",
    first: "c4",
    label: "சொல், வரி அமைப்பு நிலை",
    labelEn: "Readability",
    question: "Is the writing arranged so that it reads smoothly?",
    lookFor:
      "These four criteria look at the arrangement. The common thread is steady rhythm: even gaps, straight lines, even line spacing. For spacing within words and between words, count the places with a clearly visible problem and tick one level. For line spacing, write the number of lines and of affected line gaps.",
  },
  {
    key: "design",
    first: "d1",
    label: "பந்தி நிலை",
    labelEn: "Visual design",
    question: "Does the paragraph look even, and like the work of one steady hand?",
    lookFor:
      "These two criteria look at the paragraph as a whole. Consistency creates visual harmony, and the texture of the writing is part of aesthetics. Ink colour is not rated.",
  },
];

/**
 * C7: the level from the number of lines and the line gaps the rater counted (n = lines − 1 gaps, k counted):
 * 0 when k = 0; 1 when k ≤ n/3; 2 when k ≤ 2n/3; 3 above that. Null when the numbers don't fit together.
 */
export function lineGapLevel(lines: number, affected: number): number | null {
  if (!Number.isInteger(lines) || !Number.isInteger(affected) || lines < 1 || lines > 50) return null;
  const n = lines - 1;
  if (affected < 0 || affected > n) return null;
  if (affected === 0) return 0;
  // Compare 3k with n and 2n to stay in whole numbers.
  return 3 * affected <= n ? 1 : 3 * affected <= 2 * n ? 2 : 3;
}

/** A Tamil criterion in the shape the choice form uses (Tamil or English text). */
export function asChoice(c: TaCriterion, english: boolean): SiCriterion {
  return {
    key: c.key,
    code: c.code,
    labelEn: c.labelEn,
    label: english ? c.labelEn : c.label,
    question: english ? c.questionEn : c.question,
    lookFor: c.lookFor,
    notJudged: c.notJudged,
    kind: c.kind === "level" ? "level" : "count",
    options: english ? c.optionsEn : c.options,
  };
}

/**
 * The options of a criterion in display order, with the value each one stores. Shown worst first, so every scale on
 * the form (1–10, levels, counts) runs from worst on the left to best on the right. Stored values do not change.
 */
export function optionsFor(c: TaCriterion, english: boolean) {
  const descriptions = english ? c.optionsEn : c.options;
  const levels = english ? LEVEL_NAMES_EN : LEVEL_NAMES;
  const counts = english ? COUNT_NAMES_EN : COUNT_NAMES;
  return descriptions
    .map((description, i) =>
      c.kind === "level" ? { value: 5 - i, name: levels[i], description } : { value: i, name: counts[i], description },
    )
    .reverse();
}

/** "How to rate" from the rubric (English); the form shows the shortened help groups instead. */
export const INSTRUCTIONS: string[] = [
  "Record H1 (overall aesthetics) from the first impression, ideally after about 10 seconds, on 1–10. Do not revise it after the detailed rating.",
  "Record L1 (legibility) on 1–10, separately from beauty, with the reference passage hidden.",
  "Rate the three groups in order: Letter legibility C1, C2, C3, C8 · Readability C4, C5, C6, C7 · Visual design D1, D2.",
  "For C1, C2, C3, C6, C8, D1 and D2, choose the one option whose description fits the paragraph best.",
  "For C4 and C5, count the places with a clearly visible problem and tick one level (None, Rare, Some or Many). For C7, write the number of lines and of affected line gaps.",
  "Assess the typical quality across the paragraph. Do not let one isolated flaw dominate, but take repeated or severe problems into account.",
  "A mistake crossed out cleanly and written again is allowed: ignore the crossed-out word. A word scribbled over until it becomes a blot is a C8 fault.",
  "Judge only how the letters are written. A letter, புள்ளி or vowel sign that is missing or added, or a different letter written correctly, is a copying error: do not lower any score for it, including H1 and L1. The team checks copying separately.",
  "Accept handwritten variants: Grantha letters and natural adult forms that differ from print. Do not judge spelling, meaning, pen colour, paper or decoration.",
  "Count each problem once, under the criterion that owns it.",
];

export const BAND_HOWTO =
  "முழுமையான அழகு, வாசிப்புத் தெளிவு: முதலில் பொருந்தும் பிரிவைத் தேர்ந்தெடுங்கள்; பின்னர் அதில் குறைந்த அல்லது உயர்ந்த எண்ணைத் தேர்ந்தெடுங்கள்.";
export const BAND_HOWTO_EN = "Overall aesthetics and Legibility: first choose the band whose description fits the paragraph, then its lower or higher number.";

export const WITHIN_BAND_HOWTO =
  "குறைகள் அதிகமாகவோ கடுமையாகவோ இருந்தால் குறைந்த எண்ணையும், அடுத்த சிறந்த பிரிவுக்கு அருகில் இருந்தால் உயர்ந்த எண்ணையும் தேர்ந்தெடுங்கள்.";
export const WITHIN_BAND_HOWTO_EN =
  "Within a band, choose the lower number when problems are more frequent or severe, the upper number when the paragraph is close to the next better band.";

export const OVERALL: ScoreQuestion = {
  code: "H1",
  label: "முழுமையான கையெழுத்து அழகு",
  question: "இந்தப் பந்தி முழுமையாகப் பார்க்கும்போது எவ்வளவு அழகாகத் தோன்றுகிறது?",
  help:
    "First impression of the whole paragraph, ideally after about 10 seconds; record it before the other ratings and do not change it afterwards. Aesthetics means how visually pleasing the writing looks as a whole, separate from how easy it is to read.",
  bands: [
    "மிகவும் அழகிய தோற்றமுடைய கையெழுத்து. முழுப் பந்தியும் பார்ப்பதற்கு மிகவும் அழகாக உள்ளது.",
    "அழகிய தோற்றமுடைய கையெழுத்து. பொதுவாக அழகாகத் தோன்றுகிறது; சில சிறிய குறைகள் மட்டும் காணப்படுகின்றன.",
    "ஓரளவு அழகிய தோற்றமுடைய கையெழுத்து. அழகான பகுதிகளும் தோற்றத்தைப் பாதிக்கும் குறைகளும் கலந்து காணப்படுகின்றன.",
    "அழகிய தோற்றம் குறைந்த கையெழுத்து. பல குறைகள் கையெழுத்தின் அழகைக் குறைக்கின்றன.",
    "அழகிய தோற்றம் மிகவும் குறைந்த கையெழுத்து. பந்தி முழுவதும் தோற்றத்தைப் பாதிக்கும் குறைகள் அதிகமாக உள்ளன.",
  ],
  low: "1 (lowest)",
  high: "10 (highest)",
};

export const OVERALL_EN: ScoreQuestion = {
  ...OVERALL,
  label: "Overall aesthetics",
  question: "How visually pleasing is this paragraph as a whole?",
  bands: [
    "Very visually pleasing overall.",
    "Visually pleasing overall, with small distractions.",
    "Moderately pleasing; positive and distracting features coexist.",
    "Limited visual appeal; distractions are prominent.",
    "Very limited visual appeal; disruptions dominate.",
  ],
};

export const LEGIBILITY: ScoreQuestion = {
  code: "L1",
  label: "வாசிப்புத் தெளிவு",
  question: "மூலப் பந்தியைப் பார்க்காமல் இந்தக் கையெழுத்தை எவ்வளவு எளிதாக வாசிக்க முடிகிறது?",
  help:
    "How easily the letters and words can be read, separately from beauty. Score how easily the text reads as written: a letter you can read only because you know the passage counts against legibility.",
  bands: [
    "கையெழுத்து முழுவதும் தெளிவாக உள்ளது; எழுத்துகளையும் சொற்களையும் சரளமாக வாசிக்க முடிகிறது.",
    "கையெழுத்து பெரும்பாலும் தெளிவாக உள்ளது; சில எழுத்துகளையோ சொற்களையோ மீண்டும் வாசித்து உறுதிப்படுத்த வேண்டியுள்ளது.",
    "கையெழுத்து ஓரளவு தெளிவாக உள்ளது; பல எழுத்துகளையும் சொற்களையும் அடையாளம் காணக் கூடுதல் கவனமும் அடிக்கடி மீளவாசிப்பும் தேவைப்படுகின்றன.",
    "கையெழுத்தின் பல பகுதிகள் தெளிவின்றிக் காணப்படுகின்றன; கவனமாக வாசித்த பின்னரும் பல சொற்களை அடையாளம் காண்பது கடினமாக உள்ளது.",
    "கையெழுத்தின் பெரும்பகுதி தெளிவின்றிக் காணப்படுகிறது; பெரும்பாலான சொற்களை உறுதியாக வாசிக்க இயலவில்லை.",
  ],
  low: "1 (hardest)",
  high: "10 (easiest)",
};

export const LEGIBILITY_EN: ScoreQuestion = {
  ...LEGIBILITY,
  label: "Legibility",
  question: "How easily can you read the handwriting without using the reference passage?",
  bands: [
    "Read effortlessly at normal viewing size.",
    "Read easily; a few items need a second look.",
    "Read with noticeable effort and repeated checking.",
    "Many words remain difficult despite careful inspection.",
    "Most of the paragraph cannot be read confidently.",
  ],
};

export const CRITERIA_INTRO = "மூன்று பிரிவுகளையும் வரிசையாக மதிப்பிடுங்கள். ஒவ்வொரு கூறிற்கும் பொருத்தமான ஒரு பதிலைத் தேர்ந்தெடுங்கள்.";
export const CRITERIA_INTRO_EN = "Rate the three groups in order. Choose one answer for each criterion; tap “Look for” to see what to judge.";

/** C7 inputs: the number of lines, and of line gaps with a problem. */
export const LINE_GAPS = {
  lines: "வரிகளின் எண்ணிக்கை",
  affected: "பாதிக்கப்பட்ட வரி இடைவெளிகள்",
  hint: (n: number) => `${n} வரி இடைவெளிகள்`,
  invalid: (n: number) => `பாதிக்கப்பட்ட இடைவெளிகள் 0 முதல் ${n} வரை இருக்க வேண்டும்.`,
};
export const LINE_GAPS_EN: typeof LINE_GAPS = {
  lines: "Number of lines",
  affected: "Affected line gaps",
  hint: (n) => `${n} line gap${n === 1 ? "" : "s"}`,
  invalid: (n) => `Affected gaps must be from 0 to ${n}.`,
};

/** Which criterion owns a problem (help dialog). The rubric gives this table in English. */
export const PROBLEM_MAP: { problem: string; code: string }[] = [
  {
    problem:
      "A part of a letter is missing, or a curve or loop is squeezed or distorted so that the letter starts to look like another (ண → ன, ல → வ, ழ → ம), or an extra line or curve is added",
    code: "C1",
  },
  { problem: "A புள்ளி is hollow, touching its consonant, or drifting away from it", code: "C2" },
  { problem: "A vowel sign (கொம்பு, aravu/kaal, kokki, the u/ū signs) sits nearer the wrong consonant, or the two parts of கொ, கோ, கௌ drift apart", code: "C2" },
  {
    problem:
      "The letter body changes height, or the tails of கு, கூ, the curl of கீ or the கொம்பு of கெ are too long, too short or squashed for the body, or a புள்ளி is oversized for its consonant",
    code: "C3",
  },
  { problem: "A letter is written over itself, a stroke is shaky, retraced or overshoots, or there is a blot or stray mark", code: "C8" },
  { problem: "Letters inside a word touch or crowd, or a gap is so wide that one word looks split (a consonant and its own signs are one unit)", code: "C4" },
  { problem: "Two words run together, or one word gap is much wider than the others", code: "C5" },
  { problem: "Letter bodies bounce above or below the line, a line rises, falls or waves, or the slant changes from word to word", code: "C6" },
  {
    problem:
      "A tail, curl or sign from one line touches the next line, two lines are squeezed, a line gap is clearly wider or narrower, or a line start drifts in or out",
    code: "C7",
  },
  {
    problem: "Some words or lines look much darker or fainter than the rest (heavy pressure, thick retracing over a stretch, a pale run), so the paragraph looks patchy",
    code: "D1",
  },
  {
    problem: "The same letter is written in two or more different ways, loops appear in some letters and not in others of the same kind, or stroke ends change style (hooked, blunt, flicked)",
    code: "D2",
  },
  { problem: "A letter, புள்ளி or vowel sign is missing or added, or a different letter is written correctly", code: "not rated (team copy check)" },
  { problem: "A word crossed out cleanly with a line, then written again", code: "not a fault" },
  { problem: "A word scribbled over until it is a blot", code: "C8" },
];

export const PROBLEM_MAP_NOTE =
  "Count each problem once. Use a second criterion only if the same spot also shows a genuinely different problem. Overall aesthetics and Legibility are overall judgements, so they may reflect any problem.";

export const TIE_BREAKS: string[] = [
  "A sign displaced from its own consonant → Pulli and vowel signs; the same sign colliding with the next line → Line spacing.",
  "A distorted letter that reads as another → Letter formation; a different letter written correctly → not rated (team copy check).",
  "The size of a கொம்பு or புள்ளி relative to its consonant → Letter size and proportion; its position and which consonant it belongs to → Pulli and vowel signs.",
  "One overwritten letter → Stroke neatness; a whole stretch that looks darker → Paragraph texture.",
  "A letter that is wrong once → Letter formation; a letter that is correct but written differently each time → Consistency of style.",
  "A steady lean → not a fault; a changing lean or a sloping line → Line alignment.",
  "Whether a letter can be read → Legibility.",
];

export const COMMENT_Q = "கருத்து";
export const COMMENT_Q_EN = "Comment";

/**
 * Weak-region issue tags per criterion (value = stored English tag). The rubric gives no closed list, so these are
 * taken from each criterion's look-fors; a native Tamil reviewer must check the Tamil labels.
 */
export const ISSUE_TAGS: Record<string, { value: string; label: string }[]> = {
  c1: [
    { value: "part_missing", label: "உறுப்பு விடுபட்டுள்ளது" },
    { value: "extra_part", label: "தேவையற்ற பகுதி" },
    { value: "curve_loop_distorted", label: "வளைவு / சுழி சிதைந்துள்ளது" },
    { value: "looks_like_other", label: "வேறு எழுத்தைப் போலத் தோன்றுகிறது" },
  ],
  c2: [
    { value: "pulli_misplaced", label: "புள்ளி தவறான இடத்தில்" },
    { value: "pulli_hollow_or_touching", label: "புள்ளி வெற்று / எழுத்தைத் தொடுகிறது" },
    { value: "sign_misplaced", label: "உயிர்க்குறி தவறான இடத்தில்" },
    { value: "sign_drifts", label: "குறி அடுத்த எழுத்தை நெருங்குகிறது" },
    { value: "two_part_split", label: "இரு பகுதிக் குறி (கொ, கோ, கௌ) விலகியுள்ளது" },
  ],
  c3: [
    { value: "body_size_jump", label: "எழுத்தளவு திடீரென மாறுகிறது" },
    { value: "extension_disproportionate", label: "நீட்சி (கு, கூ, கீ) விகிதமின்றி" },
    { value: "sign_height_off", label: "குறியின் அளவு பொருந்தவில்லை" },
    { value: "pulli_oversized", label: "புள்ளி மிகப் பெரியது" },
  ],
  c8: [
    { value: "overwritten", label: "மேல் எழுதப்பட்டுள்ளது" },
    { value: "shaky_stroke", label: "நடுங்கும் கோடு" },
    { value: "retraced", label: "மீண்டும் வரைந்த கோடு" },
    { value: "overshoot", label: "வால் / கொக்கி அதிகமாக நீள்கிறது" },
    { value: "blot", label: "கறை / தேவையற்ற குறி" },
    { value: "scribbled_over", label: "அடித்துக் கறையாக்கப்பட்ட சொல்" },
  ],
  c4: [
    { value: "letters_touching", label: "எழுத்துகள் தொடுகின்றன / இணைந்துள்ளன" },
    { value: "letters_crowded", label: "எழுத்துகள் நெருக்கமாக" },
    { value: "false_gap", label: "சொல்லினுள் தேவையற்ற இடைவெளி" },
  ],
  c5: [
    { value: "words_run_together", label: "சொற்கள் ஒன்றோடொன்று இணைகின்றன" },
    { value: "word_gap_too_large", label: "சொல் இடைவெளி மிக அதிகம்" },
  ],
  c6: [
    { value: "above_line", label: "வரிக்கு மேலே எழுகிறது" },
    { value: "below_line", label: "வரிக்குக் கீழே இறங்குகிறது" },
    { value: "line_drifts", label: "வரி ஏறுகிறது / இறங்குகிறது / அலைகிறது" },
    { value: "slant_changes", label: "சாய்வு மாறுகிறது" },
  ],
  c7: [
    { value: "lines_collide", label: "வரிகள் மோதுகின்றன" },
    { value: "lines_squeezed", label: "வரிகள் நெருக்கமாக உள்ளன" },
    { value: "line_gap_uneven", label: "வரி இடைவெளி சீரில்லை" },
    { value: "margin_drifts", label: "வரித் தொடக்கம் நகர்கிறது" },
    { value: "edge_crowding", label: "எழுதும் பகுதியின் ஓரத்தை நெருங்குகிறது" },
  ],
  d1: [
    { value: "dark_patch", label: "கருமையான பகுதி" },
    { value: "faint_patch", label: "வெளிறிய பகுதி" },
    { value: "dense_patch", label: "நெருக்கமான, அடர்த்தியான பகுதி" },
  ],
  d2: [
    { value: "form_switch", label: "ஒரே எழுத்து வேறு முறையில்" },
    { value: "loop_inconsistent", label: "சுழி சில எழுத்துகளில் மட்டும்" },
    { value: "stroke_end_style", label: "கோட்டு முடிவின் பாணி மாறுகிறது" },
  ],
};

export const ISSUE_TAGS_EN: Record<string, { value: string; label: string }[]> = {
  c1: [
    { value: "part_missing", label: "Component missing" },
    { value: "extra_part", label: "Extra line or curve" },
    { value: "curve_loop_distorted", label: "Curve / loop distorted" },
    { value: "looks_like_other", label: "Looks like another letter" },
  ],
  c2: [
    { value: "pulli_misplaced", label: "Pulli misplaced" },
    { value: "pulli_hollow_or_touching", label: "Pulli hollow / touching" },
    { value: "sign_misplaced", label: "Vowel sign misplaced" },
    { value: "sign_drifts", label: "Sign drifts towards the next letter" },
    { value: "two_part_split", label: "Two-part sign (கொ, கோ, கௌ) split" },
  ],
  c3: [
    { value: "body_size_jump", label: "Sudden size change" },
    { value: "extension_disproportionate", label: "Tail (கு, கூ, கீ) out of proportion" },
    { value: "sign_height_off", label: "Sign size does not match" },
    { value: "pulli_oversized", label: "Pulli oversized" },
  ],
  c8: [
    { value: "overwritten", label: "Overwritten" },
    { value: "shaky_stroke", label: "Shaky stroke" },
    { value: "retraced", label: "Retraced stroke" },
    { value: "overshoot", label: "Tail / hook overshoots" },
    { value: "blot", label: "Blot / stray mark" },
    { value: "scribbled_over", label: "Word scribbled into a blot" },
  ],
  c4: [
    { value: "letters_touching", label: "Letters touching / chained" },
    { value: "letters_crowded", label: "Letters crowded" },
    { value: "false_gap", label: "False gap inside the word" },
  ],
  c5: [
    { value: "words_run_together", label: "Words run together" },
    { value: "word_gap_too_large", label: "Word gap too large" },
  ],
  c6: [
    { value: "above_line", label: "Rises above the line" },
    { value: "below_line", label: "Drops below the line" },
    { value: "line_drifts", label: "Line rises / falls / waves" },
    { value: "slant_changes", label: "Slant changes" },
  ],
  c7: [
    { value: "lines_collide", label: "Lines collide" },
    { value: "lines_squeezed", label: "Lines squeezed" },
    { value: "line_gap_uneven", label: "Uneven line gap" },
    { value: "margin_drifts", label: "Line start drifts" },
    { value: "edge_crowding", label: "Crowds the edge of the area" },
  ],
  d1: [
    { value: "dark_patch", label: "Darker patch" },
    { value: "faint_patch", label: "Fainter patch" },
    { value: "dense_patch", label: "Dense, crowded patch" },
  ],
  d2: [
    { value: "form_switch", label: "Same letter written differently" },
    { value: "loop_inconsistent", label: "Loop in some letters only" },
    { value: "stroke_end_style", label: "Stroke-end style changes" },
  ],
};

/** Tamil boxes have no letter-part list (the Sinhala A1 parts don't carry over). */
export const PARTS: { value: string; label: string }[] = [];

/**
 * Flags for boxes that are not about one criterion. A cleanly crossed-out word is not a fault in v0.5.1.5, so there is
 * no correction flag; a copying error is not rated but can still be marked for the team's copy check.
 */
export const FLAGS: { value: "illegible" | "copy_error"; label: string }[] = [
  { value: "illegible", label: "வாசிக்க இயலாத எழுத்து" },
  { value: "copy_error", label: "நகல் பிழை (விடுபட்ட / கூடுதல் எழுத்து அல்லது குறி)" },
];

export const FLAGS_EN: typeof FLAGS = [
  { value: "illegible", label: "Illegible letter" },
  { value: "copy_error", label: "Copying error (missing / added letter or sign)" },
];

export const SEVERITY = {
  2: "சாதாரண தூரத்தில் தெளிவாகத் தெரிகிறது",
  3: "சொல்லையோ வரியையோ பாதிக்கிறது",
} as const;

export const SEVERITY_EN = {
  2: "Clearly visible at normal viewing distance",
  3: "Spoils the word or line",
} as const;
