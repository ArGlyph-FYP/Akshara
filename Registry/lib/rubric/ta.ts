/**
 * Rubric for Tamil Script v0.5.2.1 (8 Dec 2026; v0.5.1.5 of 27 Nov, revised after the expert review with Prof. D. Udaya Kumar, with
 * O and L as in the Sinhala rubric), rater-facing text.
 * Each paragraph gets 12 answers: O and L on 1–10; C1, C2, C3, C8, C6, D1, D2 one of five levels; C4 and C5 one of four;
 * C7 the number of lines and of affected line gaps, which the form turns into one of four levels.
 * Tamil text is taken from the rubric document. Where the document gives a passage only in English (most "what to judge"
 * text, several questions, the problem table), the English is kept for the English view and the Tamil view shows a draft
 * translation (lookForTa, notJudgedTa, questionTa, PROBLEM_MAP_TA, TIE_BREAKS_TA…); a native Tamil reviewer must check it.
 * Codes (O and L, as in the Sinhala rubric, were H1 and L1 until v0.5.2.1; C1–C8, D1, D2) and stored values stay in English so exports line up with the rubric document. Raters
 * never see the codes: the form shows criterion names, and the text below refers to criteria by name.
 * INSTRUCTIONS keeps the rubric's own wording with codes; the form shows the help groups instead.
 */
import type { Bands, ScoreQuestion, SiCriterion } from "./si";

export const RUBRIC_DOC_VERSION = "0.5.2.1";
/**
 * Stored on studies, criteria and ratings. Earlier Tamil ratings (v0.3: C1–C8 each 1–10) carry 1. v0.5.1.5 changes the
 * answers (levels and counts instead of 1–10, plus D1 and D2), so it is stored as 5.
 * v0.5.2.1 (8 Dec 2026) only renames H1 and L1 to O and L (see CODE_MAP); answers and keys are unchanged, so it stays 5.
 */
export const RUBRIC_VERSION = 5;

/** Old code → new code (v0.5.2.1, as in the Sinhala rubric). Criterion codes C1–C8, D1, D2 and all keys are unchanged. */
export const CODE_MAP: Record<string, string> = { H1: "O", L1: "L" };

/** Five bands, best first: 9–10, 7–8, 5–6, 3–4, 1–2 (O and L). */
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
  /** Tamil versions of lookFor and notJudged (draft translation; a native Tamil reviewer must check them). */
  lookForTa: string;
  notJudgedTa: string;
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
    question: "எழுத்துகளின் உறுப்புகள் முழுமையாகவும் அவற்றின் தனித்துவமான வடிவங்கள் தெளிவாகவும் அமைந்துள்ளனவா?",
    questionEn: "Are the letters complete and clearly formed, with their distinctive shapes preserved?",
    lookFor:
      "Whether each letter has its conventional parts and balanced curves, loops and openings, using accepted adult forms rather than a printed font. Look for: **a small end stroke or curve left out** (for example in க, ச, த); **a squeezed or distorted loop that makes the letter look like another** (ண → ன, ல → வ, ழ → ம; the arrow shows a possible misreading, not an equivalence); **an extra line or curve** (for example in ம).",
    notJudged:
      "**Not judged here:** sign placement (Pulli and vowel-sign placement), size (Letter size and proportion), stroke tidiness (Stroke neatness), a letter written correctly but in different ways (Consistency of style) or whether a letter can be read (Legibility). **A different letter written correctly is not rated**; the team checks copying.",
    lookForTa:
      "ஒவ்வொரு எழுத்துக்கும் அதற்குரிய உறுப்புகளும் சமநிலையான வளைவுகள், சுழிகள், திறப்புகளும் உள்ளனவா என்பதைப் பாருங்கள்; அச்சு எழுத்துருவை அல்ல, வயது வந்தோரின் ஏற்கப்பட்ட கையெழுத்து வடிவங்களை அடிப்படையாகக் கொள்ளுங்கள். கவனிக்க: **விடுபட்ட சிறிய முடிவுக் கோடு அல்லது வளைவு** (எ.கா. க, ச, த); **எழுத்தை வேறு எழுத்துப் போலக் காட்டும் நெருக்கப்பட்ட அல்லது சிதைந்த சுழி** (ண → ன, ல → வ, ழ → ம; அம்புக்குறி சாத்தியமான தவறான வாசிப்பைக் காட்டுகிறது, இரண்டும் ஒன்று என்பதை அல்ல); **தேவையற்ற கூடுதல் கோடு அல்லது வளைவு** (எ.கா. ம-வில்).",
    notJudgedTa:
      "**இங்கு மதிப்பிடாதவை:** குறிகளின் இடம் (“புள்ளி, உயிர்க்குறி அமைவு”), அளவு (“அளவும் விகிதமும்”), கோடுகளின் சீர்மை (“கோடுகளின் நேர்த்தி”), சரியாக இருந்தும் வேறு வேறு முறையில் எழுதப்பட்ட எழுத்து (“நடை ஒருமைப்பாடு”), எழுத்தை வாசிக்க முடிகிறதா என்பது (“வாசிப்புத் தெளிவு”). **சரியாக எழுதப்பட்ட வேறு எழுத்து மதிப்பிடப்படுவதில்லை**; குழு நகலைச் சரிபார்க்கும்.",
    options: [
      "பந்தி முழுவதும் எழுத்துகளின் வடிவங்களும் உறுப்புகளும் முறையாகவும் சீராகவும் அமைந்துள்ளன.",
      "பெரும்பாலான எழுத்துகளின் வடிவங்களும் உறுப்புகளும் முறையாக அமைந்துள்ளன; சில எழுத்துகளில் மட்டும் சிறிய குறைபாடுகள் காணப்படுகின்றன.",
      "பல எழுத்துகள் முறையாக அமைந்திருந்தாலும், அவற்றின் வடிவங்களிலும் உறுப்புகளிலும் அடிக்கடி குறைபாடுகள் காணப்படுகின்றன.",
      "பல எழுத்துகளின் வடிவங்கள் சிதைந்துள்ளன அல்லது அவற்றின் உறுப்புகள் முழுமையாக அமைந்திருக்கவில்லை; சில எழுத்துகள் வேறு எழுத்துகளைப் போலத் தோன்றுகின்றன.",
      "பந்தியின் பெரும்பகுதியில் எழுத்துகளின் வடிவங்களும் உறுப்புகளும் மிகவும் சிதைந்துள்ளன.",
    ],
    optionsEn: [
      "Letter shapes and components are consistently well formed throughout the paragraph.",
      "Most letters are well formed, with only a few minor irregularities in their shapes or components.",
      "Many letters are well formed, but irregularities in letter shapes and components occur repeatedly.",
      "Many letters have distorted shapes or incomplete components; some may be mistaken for other letters.",
      "Letter shapes and components are severely distorted across most of the paragraph.",
    ],
  },
  {
    key: "c2",
    code: "C2",
    labelEn: "Pulli and vowel-sign placement",
    label: "புள்ளி மற்றும் உயிர்க்குறிகளின் அமைவு",
    group: "letter",
    kind: "level",
    question:
      "புள்ளிகளும் உயிர்க்குறிகளும் சரியான இடங்களில் அமைந்துள்ளனவா? உயிர்க்குறிகளின் அனைத்துப் பகுதிகளும் அவற்றுக்குரிய எழுத்தைச் சேர்ந்தவை என்பது தெளிவாகத் தெரிகிறதா?",
    questionEn:
      "Are the pulli and vowel signs correctly placed? Are all components of each vowel sign clearly associated with the letter they belong to?",
    lookFor:
      "Check whether each pulli or vowel sign, including all its components, is positioned so that it **clearly belongs to its intended letter**. **A sign does not have to touch the letter it belongs to.**\nLook for **a small, solid pulli above the middle region of its letter**, rather than a hollow circle, a mark touching the letter or a displaced mark. Check that **all vowel-sign components in கொ, கோ and கௌ clearly belong to the intended letter**; that **the கொம்பு of கெ is closer to க than to the preceding letter**; and that the vowel signs in கி, கீ, கு, கூ, சு and சூ are placed appropriately for their respective letterforms.",
    notJudged:
      "**Do not deduct points here for missing or extra marks** caused by copying errors; the research team checks these separately. A sign touching writing on another line belongs to Line spacing. The length or size of a sign relative to its letter belongs to Letter size and proportion.",
    lookForTa:
      "ஒவ்வொரு புள்ளியும் உயிர்க்குறியும் **அதற்குரிய எழுத்தைச் சேர்ந்தது என்பது தெளிவாகத் தெரியும்படி** அமைந்துள்ளதா என்பதைக் கவனியுங்கள். உயிர்க்குறியின் அனைத்துப் பகுதிகளையும் கவனியுங்கள். **குறி அதற்குரிய எழுத்தைத் தொட வேண்டிய அவசியமில்லை.**\nபுள்ளி **எழுத்தின் நடுப்பகுதிக்குச் சற்று மேலே, உள்ளே வெற்றிடமில்லாத சிறிய புள்ளியாக** அமைந்துள்ளதா என்பதைக் கவனியுங்கள். அது எழுத்தைத் தொடாமலும் உரிய இடத்திலிருந்து விலகாமலும் இருக்க வேண்டும். **கொ, கோ, கௌ ஆகியவற்றின் உயிர்க்குறிப் பகுதிகள் அனைத்தும்** அவற்றுக்குரிய எழுத்தைச் சேர்ந்தவை என்பது தெளிவாகத் தெரிய வேண்டும். **கெ என்பதிலுள்ள கொம்பு, அதற்கு முந்தைய எழுத்தைவிட க என்ற எழுத்துக்கு அருகில்** இருக்க வேண்டும். கி, கீ, கு, கூ, சு, சூ ஆகியவற்றின் உயிர்க்குறிகள் அந்தந்த எழுத்தின் வடிவத்திற்கேற்ப உரிய இடத்தில் அமைந்திருக்க வேண்டும்.",
    notJudgedTa:
      "**இந்த அளவுகோலில் மதிப்பிட வேண்டாதவை:** நகலெடுக்கும் போது குறிகள் விடுபட்டிருந்தாலோ கூடுதலாக எழுதப்பட்டிருந்தாலோ அதற்காக **இங்கு மதிப்பெண்ணைக் குறைக்க வேண்டாம்**. இவற்றை ஆய்வுக் குழு தனியாகச் சரிபார்க்கும். ஒரு குறி வேறொரு வரியில் உள்ள எழுத்தைத் தொட்டிருந்தால், அதை “வரி இடைவெளி” என்ற அளவுகோலில் மதிப்பிடுங்கள். எழுத்துடன் ஒப்பிடும்போது குறியின் நீளம் அல்லது அளவு எவ்வாறு உள்ளது என்பதை “எழுத்துகளின் அளவும் விகிதமும்” என்ற அளவுகோலில் மதிப்பிடுங்கள்.",
    options: [
      "பந்தி முழுவதும் புள்ளிகளும் உயிர்க்குறிகளும் உரிய இடங்களில் அமைந்துள்ளன; அவை எந்த மெய்யெழுத்துக்குரியவை என்பதும் தெளிவாகத் தெரிகிறது.",
      "பெரும்பாலான குறிகள் உரிய இடங்களில் அமைந்துள்ளன; சில இடங்களில் மட்டும் சிறிய அமைவுக் குறைபாடுகள் காணப்படுகின்றன.",
      "பல இடங்களில் குறிகளின் அமைவு சீரற்றுள்ளது; இருப்பினும் பெரும்பாலான குறிகள் எந்த மெய்யெழுத்துக்குரியவை என்பது தெளிவாகத் தெரிகிறது.",
      "பல குறிகள் உரிய இடங்களில் அமையாமல் அல்லது அருகிலுள்ள வேறு எழுத்துகளுக்குரியவை போலத் தோன்றி, அவை எந்த எழுத்துக்குரியவை என்பதில் குழப்பம் ஏற்படுகிறது.",
      "பந்தியின் பெரும்பகுதியில் புள்ளிகளும் உயிர்க்குறிகளும் தவறான இடங்களில் அமைந்துள்ளன அல்லது அவை எந்த மெய்யெழுத்துக்குரியவை என்பது தெளிவாகத் தெரியவில்லை.",
    ],
    optionsEn: [
      "All signs are correctly positioned and clearly associated with their consonants throughout the paragraph.",
      "Most signs are correctly positioned and clearly associated with their consonants, with only a few minor placement irregularities.",
      "Sign placement is irregular in several places, but it is still clear which consonant most signs belong to.",
      "Many signs are misplaced or appear to belong to neighbouring letters, making their association unclear.",
      "Throughout most of the paragraph, signs are badly positioned or it is unclear which consonants they belong to.",
    ],
  },
  {
    key: "c3",
    code: "C3",
    labelEn: "Letter size and proportion",
    label: "எழுத்துகளின் அளவும் விகிதமும்",
    group: "letter",
    kind: "level",
    question: "ஒத்த எழுத்துகளின் அளவு சீராக உள்ளதா? வால், சுழி, கொம்பு, அரவு, புள்ளி போன்ற பகுதிகள் அந்தந்த எழுத்திற்கு ஏற்ற அளவில் உள்ளனவா?",
    questionEn: "Are comparable letters consistent in size? Are their tails, curls and signs, such as கொம்பு, அரவு and புள்ளி, proportionate to their letter bodies?",
    lookFor:
      "**Only size and proportion:** the height of letter bodies, and the size of each extension or sign relative to its own consonant. Compare similar letter bodies across the paragraph, and the balance between each body and its own extensions: the tails of கு, கூ, the curl of கீ, and signs such as the கொம்பு of கெ and the அரவு of கா relative to their consonant, and the size of a புள்ளி. **Small or large writing overall is fine**, and Tamil letters naturally differ in width and height; school four-line proportions inform anatomy but are not an adult size target.",
    notJudged: "**Not judged here:** sign placement (Pulli and vowel-sign placement), where a letter sits on the line (Line alignment) or the shape inside a letter (Letter formation).",
    lookForTa:
      "**அளவும் விகிதமும் மட்டும்:** எழுத்து உடற்பகுதிகளின் உயரம், ஒவ்வொரு நீட்சி அல்லது குறியின் அளவு அதன் மெய்யெழுத்துடன் ஒப்பிடுகையில். பந்தி முழுவதும் ஒத்த உடற்பகுதிகளை ஒப்பிடுங்கள்; ஒவ்வொரு உடற்பகுதிக்கும் அதன் நீட்சிகளுக்கும் இடையிலான சமநிலையையும் பாருங்கள்: கு, கூ-வின் வால்கள், கீ-யின் சுழி, கெ-வின் கொம்பு, கா-வின் அரவு போன்ற குறிகள், புள்ளியின் அளவு. **ஒட்டுமொத்தமாகச் சிறிய அல்லது பெரிய கையெழுத்து பரவாயில்லை**; தமிழ் எழுத்துகள் இயல்பாகவே அகலத்திலும் உயரத்திலும் வேறுபடுகின்றன. பள்ளியின் நான்கு வரி விகிதங்கள் வடிவத்தைப் புரிந்துகொள்ள உதவும்; ஆனால் அவை வயது வந்தோருக்கான அளவு இலக்கு அல்ல.",
    notJudgedTa:
      "**இங்கு மதிப்பிடாதவை:** குறிகளின் இடம் (“புள்ளி, உயிர்க்குறி அமைவு”), எழுத்து வரியில் அமரும் இடம் (“வரி ஒழுங்கும் சாய்வும்”), எழுத்தின் உள் வடிவம் (“எழுத்து வடிவம்”).",
    options: [
      "பந்தி முழுவதும் ஒத்த எழுத்துகளின் அளவு சீராக உள்ளது; அவற்றின் நீட்சிகளும் குறிகளும் எழுத்தின் உடற்பகுதிக்கு ஏற்ற அளவில் அமைந்துள்ளன.",
      "எழுத்துகளின் அளவும் விகிதமும் பெரும்பாலும் சீராக உள்ளன; சில இடங்களில் மட்டும் சிறிய வேறுபாடுகள் காணப்படுகின்றன.",
      "பல எழுத்துகளின் அளவும் விகிதமும் சீராக இருந்தாலும், சில இடங்களில் அடிக்கடி வேறுபாடுகள் காணப்படுகின்றன.",
      "பல சொற்களில் ஒத்த எழுத்துகளின் அளவு குறிப்பிடத்தக்க வகையில் மாறுகிறது; நீட்சிகளும் குறிகளும் எழுத்தின் உடற்பகுதிக்கு ஏற்ற விகிதத்தில் இல்லை.",
      "பந்தியின் பெரும்பகுதியில் எழுத்துகளின் அளவும் விகிதமும் மிகவும் சீரற்றுக் காணப்படுகின்றன.",
    ],
    optionsEn: [
      "Comparable letters are consistent in size, and their extensions and signs are proportionate.",
      "Letter size and proportions are mostly consistent, with only a few minor variations.",
      "Letter size or proportion varies repeatedly in several places, although many letters remain well proportioned.",
      "Many words contain noticeable differences in the size of comparable letters or extensions and signs that are out of proportion.",
      "Major inconsistencies in letter size and proportion occur throughout most of the paragraph.",
    ],
  },
  {
    key: "c8",
    code: "C8",
    labelEn: "Stroke neatness and control",
    label: "எழுத்துக் கோடுகளின் நேர்த்தி",
    group: "letter",
    kind: "level",
    question: "எழுத்துக் கோடுகள் எவ்வளவு சீராகவும் நேர்த்தியாகவும் உள்ளன?",
    questionEn: "How steady and neat are the handwritten strokes?",
    lookFor:
      "Check whether **the handwritten strokes are steady and neat**. Look for:\n• **Shaky or uneven lines.**\n• **Strokes drawn over repeatedly** instead of just once.\n• **Tails or hooks that extend** unintentionally beyond where they should stop.\n• **Ink blots and unwanted marks.**\n**A word neatly crossed out with a single line and rewritten is not a fault.** However, **repeatedly scribbling over a word until it becomes a blot is a fault.** Do not judge pen colour or shadows caused by scanning.",
    notJudged:
      "**Which criterion applies?** A whole section of writing that appears darker or lighter belongs to Paragraph texture. Do not judge the letter's shape here. If overwriting also distorts its distinctive shape, assess that additional problem under Letter formation too.",
    lookForTa:
      "**எழுத்துக் கோடுகள் சீராகவும் நேர்த்தியாகவும் உள்ளனவா** என்பதைப் பாருங்கள். குறிப்பாகப் பின்வருவனவற்றைக் கவனியுங்கள்:\n• கோடுகளில் **நடுக்கம் அல்லது சீரற்ற தன்மை** காணப்படுதல்.\n• ஏற்கெனவே எழுதிய **கோட்டின் மீது மீண்டும் மீண்டும் கோடிடுதல்**.\n• வால், கொக்கி போன்ற பகுதிகள் முடிவடைய வேண்டிய இடத்தைத் **தாண்டித் தேவையின்றி நீளுதல்**.\n• **மைக் கறைகள் அல்லது தேவையற்ற கோடுகள்** காணப்படுதல்.\n**தவறாக எழுதிய சொல்லை ஒரே கோட்டால் தெளிவாகக் கோடிட்டு மீண்டும் எழுதுவது குறையல்ல.** ஆனால், **ஒரு சொல்லின் மீது பலமுறை கிறுக்கி, மைக் கறைபோல் ஆக்குவது குறையாகும்.** பேனாவின் நிறத்தையோ ஸ்கேன் செய்யும்போது தோன்றும் நிழல்களையோ மதிப்பிட வேண்டாம்.",
    notJudgedTa:
      "**எந்த அளவுகோலில் மதிப்பிட வேண்டும்?** பந்தியின் ஒரு பகுதி முழுவதும் அதிகக் கருமையாகவோ வெளிறியதாகவோ தோன்றினால், அதை “அடர்த்திச் சீர்மை” அளவுகோலில் மதிப்பிடுங்கள். எழுத்தின் அடிப்படை வடிவத்தை இங்கு மதிப்பிட வேண்டாம். மீண்டும் கோடிட்டு எழுதியதால் எழுத்தின் தனித்துவமான வடிவமும் சிதைந்திருந்தால் மட்டுமே “எழுத்து வடிவம்” அளவுகோலிலும் மதிப்பிடுங்கள்.",
    options: [
      "பந்தி முழுவதும் எழுத்துக் கோடுகள் சீராகவும் நேர்த்தியாகவும் உள்ளன; ஒரே கோட்டின் மீது மீண்டும் எழுதுதலோ தேவையற்ற குறிகளோ காணப்படவில்லை.",
      "பெரும்பாலான எழுத்துக் கோடுகள் சீராக உள்ளன; ஓரிரு எழுத்துகளில் மட்டும் சிறிய நடுக்கமோ மீண்டும் கோடிட்டு எழுதிய தடமோ காணப்படுகிறது.",
      "பல இடங்களில் கோடுகளில் நடுக்கமோ மீண்டும் கோடிட்டு எழுதிய தடங்களோ காணப்படுகின்றன; இருப்பினும் பெரும்பாலான கோடுகள் ஓரளவு சீராக உள்ளன.",
      "பல எழுத்துகளில் நடுக்கமான கோடுகள், மீண்டும் கோடிட்டு எழுதிய தடங்கள் அல்லது மைக் கறைகள் காணப்படுவதால் கையெழுத்து நேர்த்தியின்றித் தோன்றுகிறது.",
      "பந்தியின் பெரும்பகுதியில் எழுத்துக் கோடுகள் மிகவும் சீரற்றுள்ளன; நடுக்கம், மீண்டும் கோடிட்ட தடங்கள் அல்லது மைக் கறைகள் அதிகமாகக் காணப்படுகின்றன.",
    ],
    optionsEn: [
      "Strokes are consistently steady and neat, without overwriting or unwanted marks.",
      "Most strokes are steady and neat, with only one or two letters showing minor wobbling or overwriting.",
      "Shaky or overwritten strokes occur repeatedly in several letters, but most strokes remain reasonably controlled.",
      "Many letters have shaky, overwritten or uncontrolled strokes, making the handwriting noticeably untidy.",
      "Severely shaky, uncontrolled or repeatedly overwritten strokes affect most of the paragraph.",
    ],
  },
  {
    key: "c4",
    code: "C4",
    labelEn: "Spacing within words",
    label: "சொல்லுக்குள் எழுத்துகளுக்கிடையிலான இடைவெளி",
    group: "layout",
    kind: "count",
    question: "சொல்லுக்குள் எழுத்துகள் ஒன்றையொன்று தொடாமலும், சொல் தேவையின்றிப் பிரியாமலும், சீரான இடைவெளியில் அமைந்துள்ளனவா?",
    questionEn: "Are the letters within each word consistently spaced, without touching or creating unintended gaps that split the word?",
    lookFor:
      "Assess the spacing between letters based on **the writer's natural spacing pattern**, without requiring every gap to be exactly the same. **Count only spacing problems that are clearly visible when viewing the paragraph at its normal size.**\n**Count each affected gap when:**\n• Two neighbouring letters **touch or appear joined**.\n• Adjacent letters are so close together that they **appear to merge**.\n• An excessive gap within a word makes it **appear as two separate words**.\n**Count each affected gap only once, even if more than one description applies.**",
    notJudged: "**Assessment boundary:** **Treat each letter, including its pulli or vowel-sign components, as a single unit.** Problems involving the placement or association of these signs belong to Pulli and vowel-sign placement. Do not count them here.",
    lookForTa:
      "எழுத்துகளுக்கிடையிலான இடைவெளியை மதிப்பிடும்போது, **எழுதுபவரின் இயல்பான எழுத்து இடைவெளியைக்** கருத்தில் கொள்ளுங்கள். எல்லா இடைவெளிகளும் ஒரே அளவில் இருக்க வேண்டிய அவசியமில்லை. **படத்தைப் பெரிதாக்காமல் பார்க்கும்போது தெளிவாகத் தெரியும் இடைவெளிக் குறைகளை மட்டும்** பந்தி முழுவதும் கணக்கிடுங்கள்.\n**பின்வரும் இடைவெளிக் குறைகளைக் கணக்கிடுங்கள்:**\n• அடுத்தடுத்த எழுத்துகள் **ஒன்றையொன்று தொடுதல் அல்லது இணைந்திருப்பது போலத் தோன்றுதல்**.\n• எழுத்துகள் மிக நெருக்கமாக அமைந்து, **ஒரே எழுத்தைப் போலத் தோன்றுதல்**.\n• ஒரு சொல்லுக்குள் அதிக இடைவெளி இருப்பதால், அந்தச் சொல் **இரண்டு தனிச் சொற்களாகத் தோன்றுதல்**.\n**ஒரே இடத்தில் ஒன்றுக்கு மேற்பட்ட குறைகள் காணப்பட்டாலும், அந்த இடைவெளியை ஒருமுறை மட்டுமே கணக்கிடுங்கள்.**",
    notJudgedTa:
      "**இந்த அளவுகோலில் மதிப்பிட வேண்டாதவை:** **ஓர் எழுத்தையும் அதற்குரிய புள்ளி அல்லது உயிர்க்குறிப் பகுதிகளையும் ஒரே அலகாகக் கருதுங்கள்.** புள்ளி மற்றும் உயிர்க்குறிகளின் அமைவு அல்லது அவை அதற்குரிய எழுத்துடன் கொண்டுள்ள தொடர்பில் காணப்படும் குறைகளை “புள்ளி மற்றும் உயிர்க்குறிகளின் அமைவு” என்ற அளவுகோலில் மதிப்பிடுங்கள். அவற்றை இங்கு கணக்கிட வேண்டாம்.",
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
    question: "சொற்களுக்கிடையிலான இடைவெளிகள் சீராகவும், சொல்லினுள் உள்ள இடைவெளிகளைவிடத் தெளிவாக அகலமாகவும் உள்ளனவா?",
    questionEn: "Are word gaps steady and clearly wider than the gaps inside words?",
    lookFor:
      "Judge the spacing between words based on **the writer's usual spacing pattern**. Word gaps should be **clearly wider than the gaps between letters within a word** and should remain reasonably consistent throughout the paragraph.\n**Count a spacing problem when:**\n• Two words are so close together that they **appear to form one word**.\n• A gap between words is **much wider than the writer's other word gaps**.\n**Count each problem location once.**",
    notJudged: "**There is no fixed measurement for word spacing.** Do not count natural spacing around punctuation marks as a problem.",
    lookForTa:
      "சொற்களுக்கிடையிலான இடைவெளியை மதிப்பிடும்போது, **எழுதுபவரின் வழக்கமான சொல் இடைவெளியை** அடிப்படையாகக் கொள்ளுங்கள். சொற்களுக்கிடையிலான இடைவெளிகள், **சொல்லுக்குள் எழுத்துகளுக்கிடையிலான இடைவெளிகளைவிடத் தெளிவாக அகலமாகவும்**, பந்தி முழுவதும் ஓரளவு சீராகவும் உள்ளனவா என்பதைப் பாருங்கள்.\n**பின்வருவனவற்றைக் குறைகளாகக் கணக்கிடுங்கள்:**\n• இரண்டு சொற்களுக்கிடையில் போதுமான இடைவெளி இல்லாமல், அவை **ஒரே சொல்லைப் போலத் தோன்றுதல்**.\n• ஒரு சொல்லின் பின்னுள்ள இடைவெளி, **எழுதுபவரின் மற்ற சொல் இடைவெளிகளைவிட மிகவும் அகலமாக** இருத்தல்.\n**குறை காணப்படும் ஒவ்வொரு இடத்தையும் ஒருமுறை மட்டும் எண்ணுங்கள்.**",
    notJudgedTa:
      "**சொற்களுக்கிடையிலான இடைவெளிக்கு நிர்ணயிக்கப்பட்ட அளவு இல்லை.** நிறுத்தற்குறிகளுக்கு அருகில் இயல்பாகக் காணப்படும் இடைவெளிகளைக் குறையாகக் கணக்கிட வேண்டாம்.",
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
    question: "ஒவ்வொரு வரியிலும் எழுத்துகள் சீராக அமைந்துள்ளனவா? வரிகள் நேராகவும் எழுத்துகளின் சாய்வு சீராகவும் உள்ளதா?",
    questionEn: "Are the letters aligned along each line? Are the lines straight and the letter slant consistent?",
    lookFor:
      "Check whether **the letters are aligned within each line**, whether **the lines run straight**, and whether **the letter slant remains consistent**. Look for:\n• Letter bodies appearing **noticeably above or below the general line**.\n• Lines that gradually **rise, fall or become wavy**.\n• Letter slant **changing noticeably between words**.\n• Letters **leaning alternately to the left and right**.\nWhen checking line alignment, **focus on the main bodies of the letters** rather than their natural upper and lower extensions. **A slight, consistent slant in either direction is acceptable** and should not be considered a fault.",
    notJudged: "**Which criterion applies?** Do not assess letter size here; that belongs to Letter size and proportion. Do not assess gaps between lines here; those belong to Line spacing.",
    lookForTa:
      "ஒவ்வொரு வரியிலும் **எழுத்துகள் சீராக அமைந்துள்ளனவா**, **வரிகள் நேராகச் செல்கின்றனவா**, **எழுத்துகளின் சாய்வு ஒரே மாதிரியாக உள்ளதா** என்பதைப் பாருங்கள். குறிப்பாகப் பின்வருவனவற்றைக் கவனியுங்கள்:\n• எழுத்துகளின் உடற்பகுதிகள் வரியின் பொதுவான அமைவிலிருந்து **மேலேயோ கீழேயோ விலகுதல்**.\n• வரிகள் படிப்படியாக **மேலே ஏறுதல், கீழே இறங்குதல் அல்லது அலைபோல் வளைதல்**.\n• எழுத்துகளின் சாய்வு **சொல்லுக்குச் சொல் குறிப்பிடத்தக்க வகையில் மாறுதல்**.\n• சில எழுத்துகள் **இடப்புறமாகவும் மற்றவை வலப்புறமாகவும் மாறி மாறிச் சாய்ந்திருத்தல்**.\nவரிகளின் சீர்மையை மதிப்பிடும்போது, **எழுத்துகளின் உடற்பகுதிகளை அடிப்படையாகக் கொள்ளுங்கள்**. இயல்பாக மேலேயோ கீழேயோ நீளும் எழுத்துப் பகுதிகளைக் குறையாகக் கருத வேண்டாம். **எழுத்துகள் ஒரே திசையில் சீராகச் சற்று சாய்ந்திருந்தால், அதைக் குறையாகக் கருத வேண்டாம்.**",
    notJudgedTa:
      "**எந்த அளவுகோலில் மதிப்பிட வேண்டும்?** எழுத்துகளின் அளவை “அளவும் விகிதமும்” அளவுகோலில் மதிப்பிடுங்கள். வரிகளுக்கிடையிலான இடைவெளியை “வரி இடைவெளி” அளவுகோலில் மதிப்பிடுங்கள். இவற்றை இங்கு கணக்கிட வேண்டாம்.",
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
    question: "வரிகள் தெளிவாகவும் சீராகவும் பிரிந்துள்ளனவா? வரித் தொடக்கங்கள் நிலையாக உள்ளனவா?",
    questionEn: "Are the lines clearly and evenly separated, with steady line starts?",
    lookFor:
      "**Count the line gaps** (the spaces between neighbouring lines) that show a problem: the tails of கு, கூ, the curl of கீ or a sign from one line touching the next line; two lines squeezed together; a gap clearly wider or narrower than the writer's other line gaps; or a line whose start drifts clearly in or out, or that is crushed against the edge of the writing area. **A ragged right edge and a short last line are normal.** A problem between two lines is counted on that gap; a problem that belongs to one line is counted on the gap above it (for the first line, the gap below). **Count each gap once, even if it has several problems.**",
    notJudged: "A sign displaced from its own consonant belongs to Pulli and vowel-sign placement; the same sign colliding with the next line is counted here.",
    lookForTa:
      "**குறையுள்ள வரி இடைவெளிகளை** (அடுத்தடுத்த வரிகளுக்கிடையிலான இடைவெளிகள்) எண்ணுங்கள்: ஒரு வரியின் கு, கூ வால்கள், கீ-யின் சுழி அல்லது ஒரு குறி அடுத்த வரியைத் தொடுவது; நெருக்கப்பட்ட இரு வரிகள்; எழுதுபவரின் மற்ற வரி இடைவெளிகளைவிடத் தெளிவாக அகலமான அல்லது குறுகிய இடைவெளி; அல்லது தொடக்கம் தெளிவாக உள்ளே அல்லது வெளியே நகரும் வரி, எழுதும் பகுதியின் ஓரத்தில் நெருக்கப்பட்ட வரி. **சீரற்ற வலது ஓரமும் குறுகிய கடைசி வரியும் இயல்பானவை.** இரு வரிகளுக்கிடையிலான குறை அந்த இடைவெளியில் எண்ணப்படும்; ஒரு வரிக்கு மட்டும் உரிய குறை அதற்கு மேலுள்ள இடைவெளியில் எண்ணப்படும் (முதல் வரிக்கு, கீழுள்ள இடைவெளி). **பல குறைகள் இருந்தாலும் ஒவ்வொரு இடைவெளியையும் ஒருமுறை மட்டும் எண்ணுங்கள்.**",
    notJudgedTa:
      "தன் மெய்யெழுத்திலிருந்து விலகிய குறி “புள்ளி, உயிர்க்குறி அமைவு” அளவுகோலுக்கு உரியது; அதே குறி அடுத்த வரியுடன் மோதினால் இங்கே எண்ணப்படும்.",
    options: [
      "எல்லா வரிகளும் தெளிவாகவும் சீராகவும் பிரிந்துள்ளன; வரித் தொடக்கங்களும் நிலையாக உள்ளன.",
      "வரி இடைவெளிகளில் மூன்றில் ஒரு பங்கு வரை பாதிக்கப்பட்டுள்ளன.",
      "வரி இடைவெளிகளில் மூன்றில் ஒரு பங்குக்கு மேல், மூன்றில் இரண்டு பங்கு வரை பாதிக்கப்பட்டுள்ளன.",
      "வரி இடைவெளிகளில் மூன்றில் இரண்டு பங்குக்கு மேல் பாதிக்கப்பட்டுள்ளன.",
    ],
    optionsEn: [
      "All lines are clearly and evenly separated, with steady line starts.",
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
      "Judge the whole paragraph **from arm's length**, before looking at single letters. The texture (or colour) of a block of text is the overall balance of dark strokes and white space. Look for: words or lines that look clearly darker because of heavy pressure or thick strokes; stretches that look faint or thin; crowded patches that look dense next to open patches. **Judge evenness, not darkness:** a light, even paragraph and a dark, even paragraph can both be Excellent.",
    notJudged:
      "A single overwritten letter belongs to Stroke neatness; spacing problems are counted under the spacing criteria (within words, between words, line spacing) and only count here when they make the paragraph look patchy as a whole. **Ink colour is not rated.**",
    lookForTa:
      "தனி எழுத்துகளைப் பார்ப்பதற்கு முன், **கை நீட்டும் தூரத்திலிருந்து** முழுப் பந்தியையும் மதிப்பிடுங்கள். உரைத் தொகுதியின் அடர்த்தி (அல்லது நிறம்) என்பது கருமையான கோடுகளுக்கும் வெள்ளை இடத்துக்கும் இடையிலான ஒட்டுமொத்தச் சமநிலை. கவனிக்க: அதிக அழுத்தம் அல்லது தடித்த கோடுகளால் தெளிவாகக் கருமையாகத் தெரியும் சொற்கள் அல்லது வரிகள்; வெளிறிய அல்லது மெல்லிய பகுதிகள்; திறந்த பகுதிகளுக்கு அருகில் அடர்ந்து தெரியும் நெருக்கமான பகுதிகள். **கருமையை அல்ல, சீர்மையை மதிப்பிடுங்கள்:** மெல்லிய சீரான பந்தியும் கருமையான சீரான பந்தியும் இரண்டுமே “மிகச் சிறப்பு” பெறலாம்.",
    notJudgedTa:
      "மேல் எழுதிய ஒரு எழுத்து “கோடுகளின் நேர்த்தி” அளவுகோலுக்கு உரியது; இடைவெளிக் குறைகள் இடைவெளி அளவுகோல்களில் (சொல்லினுள், சொற்களுக்கிடையில், வரி இடைவெளி) எண்ணப்படுகின்றன; அவை பந்தியை முழுமையாகத் திட்டுத்திட்டாகக் காட்டினால் மட்டுமே இங்கே கணக்கில் வரும். **மையின் நிறம் மதிப்பிடப்படுவதில்லை.**",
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
      "Whether the paragraph looks like the work of one steady hand. Look for: **the same letter written in two or more different ways** (for example து sometimes with and sometimes without its lower bowl); loops present in some letters and missing in others of the same kind; stroke starts and ends that change style (hooked, blunt, flicked) without reason. Either form of a letter is accepted; switching between forms is what this criterion notices. **Compare letters inside this paragraph only.**",
    notJudged: "A letter that is wrong belongs to Letter formation; a letter that changes size to Letter size and proportion; a changing slant to Line alignment.",
    lookForTa:
      "பந்தி ஒரே நிதானமான கையால் எழுதப்பட்டது போலத் தோன்றுகிறதா என்பதைப் பாருங்கள். கவனிக்க: **ஒரே எழுத்து இரண்டு அல்லது அதற்கு மேற்பட்ட முறைகளில் எழுதப்படுவது** (எ.கா. து சில இடங்களில் கீழ்ச் சுழியுடனும் சில இடங்களில் அது இல்லாமலும்); ஒரே வகை எழுத்துகளில் சிலவற்றில் மட்டும் சுழி இருப்பது; காரணமின்றி பாணி மாறும் கோட்டுத் தொடக்கங்களும் முடிவுகளும் (கொக்கி, மழுங்கல், சுண்டல்). ஒரு எழுத்தின் எந்த வடிவமும் ஏற்கப்படும்; வடிவங்களுக்கிடையே மாறுவதையே இந்த அளவுகோல் கவனிக்கிறது. **இந்தப் பந்தியினுள் உள்ள எழுத்துகளை மட்டும் ஒப்பிடுங்கள்.**",
    notJudgedTa:
      "தவறான எழுத்து “எழுத்து வடிவம்” அளவுகோலுக்கு உரியது; அளவு மாறும் எழுத்து “அளவும் விகிதமும்” அளவுகோலுக்கு; மாறும் சாய்வு “வரி ஒழுங்கும் சாய்வும்” அளவுகோலுக்கு.",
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
export const GROUPS: {
  key: TaGroup;
  first: string;
  label: string;
  labelEn: string;
  question: string;
  lookFor: string;
  /** Tamil question and guidance (draft translation). */
  questionTa: string;
  lookForTa: string;
}[] = [
  {
    key: "letter",
    first: "c1",
    label: "எழுத்து வடிவம்",
    labelEn: "Letter form",
    question: "Are the letters clearly and consistently formed?",
    lookFor: "These four criteria look at **single letters**. They carry most of the Tamil letter-form knowledge.",
    questionTa: "எழுத்துகளின் வடிவங்களும் உறுப்புகளும் தெளிவாகவும் சீராகவும் அமைந்துள்ளனவா?",
    lookForTa:
      "இந்த நான்கு அளவுகோல்களும் **தனித்தனி எழுத்துகளைப்** பார்க்கின்றன. தமிழ் எழுத்து வடிவம் பற்றிய அறிவின் பெரும்பகுதி இவற்றில் உள்ளது.",
  },
  {
    key: "layout",
    first: "c4",
    label: "சொல் இடைவெளியும் வரி அமைப்பும்",
    labelEn: "Spacing and lines",
    question: "Are the spaces within and between words, and the lines, arranged consistently?",
    lookFor:
      "These four criteria look at the arrangement. The common thread is steady rhythm: even gaps, straight lines, even line spacing. For spacing within words and between words, **count the places with a clearly visible problem** and choose one level. For line spacing, **set the number of lines and tap each affected line gap**.",
    questionTa: "சொல்லுக்குள்ளும் சொற்களுக்கிடையிலும் உள்ள இடைவெளிகளும், வரிகளின் அமைப்பும் சீராக உள்ளனவா?",
    lookForTa:
      "இந்த நான்கு அளவுகோல்களும் எழுத்தின் ஒழுங்கமைப்பைப் பார்க்கின்றன. பொதுவான அம்சம் சீரான தாளம்: சீரான இடைவெளிகள், நேரான வரிகள், சீரான வரி இடைவெளி. சொல்லினுள் இடைவெளிக்கும் சொற்களுக்கிடையிலான இடைவெளிக்கும், **தெளிவாகத் தெரியும் குறையுள்ள இடங்களை எண்ணி** ஒரு நிலையைத் தேர்ந்தெடுங்கள். வரி இடைவெளிக்கு, **வரிகளின் எண்ணிக்கையை அமைத்து, குறையுள்ள ஒவ்வொரு இடைவெளியையும் தட்டுங்கள்**.",
  },
  {
    key: "design",
    first: "d1",
    label: "பந்தியின் தோற்றம்",
    labelEn: "Look of the paragraph",
    question: "Are the paragraph's overall appearance and handwriting style consistent?",
    lookFor:
      "These two criteria look at the paragraph as a whole. Consistency creates visual harmony, and the texture of the writing is part of aesthetics. **Ink colour is not rated.**",
    questionTa: "பந்தியின் ஒட்டுமொத்தத் தோற்றமும் கையெழுத்துப் பாணியும் சீராக உள்ளனவா?",
    lookForTa:
      "இந்த இரண்டு அளவுகோல்களும் பந்தியை முழுமையாகப் பார்க்கின்றன. சீர்மை காட்சி இசைவை உருவாக்குகிறது; எழுத்தின் அடர்த்தியும் அழகின் ஒரு பகுதி. **மையின் நிறம் மதிப்பிடப்படுவதில்லை.**",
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
    lookFor: english ? c.lookFor : c.lookForTa,
    notJudged: english ? c.notJudged : c.notJudgedTa,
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
  "Record O (overall aesthetics) from the first impression, ideally after about 10 seconds, on 1–10. Do not revise it after the detailed rating.",
  "Record L (legibility) on 1–10, separately from beauty, with the reference passage hidden.",
  "Rate the three groups in order: Letter form C1, C2, C3, C8 · Spacing and lines C4, C5, C6, C7 · Look of the paragraph D1, D2.",
  "For C1, C2, C3, C6, C8, D1 and D2, choose the one option whose description fits the paragraph best.",
  "For C4 and C5, count the places with a clearly visible problem and tick one level (None, Rare, Some or Many). For C7, set the number of lines and tap each affected line gap.",
  "Assess the typical quality across the paragraph. Do not let one isolated flaw dominate, but take repeated or severe problems into account.",
  "A mistake crossed out cleanly and written again is allowed: ignore the crossed-out word. A word scribbled over until it becomes a blot is a C8 fault.",
  "Judge only how the letters are written. A letter, புள்ளி or vowel sign that is missing or added, or a different letter written correctly, is a copying error: do not lower any score for it, including O and L. The team checks copying separately.",
  "Accept handwritten variants: Grantha letters and natural adult forms that differ from print. Do not judge spelling, meaning, pen colour, paper or decoration.",
  "Count each problem once, under the criterion that owns it.",
];

export const BAND_HOWTO =
  "ஒட்டுமொத்த அழகு, வாசிப்புத் தெளிவு: முதலில் பொருந்தும் பிரிவைத் தேர்ந்தெடுங்கள்; பின்னர் அதில் குறைந்த அல்லது உயர்ந்த எண்ணைத் தேர்ந்தெடுங்கள்.";
export const BAND_HOWTO_EN = "Overall aesthetics and Legibility: first choose the band whose description fits the paragraph, then its lower or higher number.";

export const WITHIN_BAND_HOWTO =
  "ஒரே மதிப்பீட்டு வரம்புக்குள், குறைகள் அதிகமாகவோ கடுமையாகவோ இருந்தால் குறைந்த மதிப்பெண்ணைத் தேர்ந்தெடுங்கள். பந்தியின் தோற்றம் அடுத்த சிறந்த நிலைக்கு நெருக்கமாக இருந்தால் உயர்ந்த மதிப்பெண்ணைத் தேர்ந்தெடுங்கள்.";
export const WITHIN_BAND_HOWTO_EN =
  "Within each score range, choose the lower number if the problems are more frequent or severe. Choose the higher number if the paragraph's appearance is closer to the better rating level.";

export const OVERALL: ScoreQuestion = {
  code: "O",
  label: "ஒட்டுமொத்த அழகு",
  question: "இந்தப் பந்தி ஒட்டுமொத்தமாக எவ்வளவு அழகாகத் தோன்றுகிறது?",
  help: "பந்தி முழுவதையும் சுமார் 10 விநாடிகள் பார்த்து, முதல் பார்வையில் தோன்றும் அழகின் அடிப்படையில் மதிப்பெண் வழங்குங்கள். மற்ற அளவுகோல்களை மதிப்பிடுவதற்கு முன் இந்த மதிப்பெண்ணைப் பதிவு செய்யுங்கள். பின்னர் அதை மாற்ற வேண்டாம். இங்கு கையெழுத்தின் ஒட்டுமொத்த அழகை மட்டுமே மதிப்பிடுங்கள்; அதை எவ்வளவு எளிதாக வாசிக்க முடிகிறது என்பதை அல்ல.",
  bands: [
    "பந்தி முழுவதும் பார்வைக்கு மிகவும் அழகாகத் தோன்றுகிறது.",
    "பந்தி பொதுவாக அழகாகத் தோன்றுகிறது; சில சிறிய குறைகள் மட்டுமே காணப்படுகின்றன.",
    "பந்தி ஓரளவு அழகாகத் தோன்றுகிறது; அழகான அம்சங்களும் தோற்றத்தைப் பாதிக்கும் குறைகளும் கலந்து காணப்படுகின்றன.",
    "பந்தி பார்வைக்கு அதிகம் அழகாகத் தோன்றவில்லை; அதன் தோற்றத்தைப் பாதிக்கும் குறைகள் பல இடங்களில் காணப்படுகின்றன.",
    "பந்தியின் பெரும்பகுதியில் தோற்றத்தைப் பெரிதும் பாதிக்கும் குறைகள் காணப்படுகின்றன; ஒட்டுமொத்த அழகு மிகவும் குறைவாக உள்ளது.",
  ],
  low: "1 (அழகு மிகக் குறைவு)",
  high: "10 (மிக அதிகம்)",
};

export const OVERALL_EN: ScoreQuestion = {
  ...OVERALL,
  help:
    "Look at the entire paragraph for about 10 seconds and give a score based on your first impression. Record this score before assessing the other criteria. Do not change it afterwards. Judge how visually pleasing the handwriting looks as a whole, not how easy it is to read.",
  low: "1 (lowest)",
  high: "10 (highest)",
  label: "Overall aesthetics",
  question: "How visually pleasing is this paragraph as a whole?",
  bands: [
    "The paragraph looks very attractive and visually pleasing overall.",
    "The paragraph looks attractive overall, with only a few minor distractions.",
    "The paragraph is moderately pleasing, with both attractive and distracting features.",
    "The paragraph has limited visual appeal, with several noticeable distractions.",
    "The paragraph has very little visual appeal, with major distractions across most of it.",
  ],
};

export const LEGIBILITY: ScoreQuestion = {
  code: "L",
  label: "வாசிப்புத் தெளிவு",
  question: "மூலப் பந்தியைப் பார்க்காமல் இந்தக் கையெழுத்தை எவ்வளவு எளிதாக வாசிக்க முடிகிறது?",
  help: "அழகிலிருந்து தனியாக, எழுத்துகளையும் சொற்களையும் எவ்வளவு எளிதாக வாசிக்க முடிகிறது. எழுதியுள்ளபடி உரை எவ்வளவு எளிதாக வாசிக்கப்படுகிறது என்பதை மதிப்பிடுங்கள்: உரை தெரிந்ததால் மட்டுமே வாசிக்க முடியும் எழுத்து வாசிப்புத் தெளிவைக் குறைக்கும்.",
  bands: [
    "கையெழுத்து முழுவதும் தெளிவாக உள்ளது; எழுத்துகளையும் சொற்களையும் சரளமாக வாசிக்க முடிகிறது.",
    "கையெழுத்து பெரும்பாலும் தெளிவாக உள்ளது; சில எழுத்துகளையோ சொற்களையோ மீண்டும் வாசித்து உறுதிப்படுத்த வேண்டியுள்ளது.",
    "கையெழுத்து ஓரளவு தெளிவாக உள்ளது; பல எழுத்துகளையும் சொற்களையும் அடையாளம் காணக் கூடுதல் கவனமும் அடிக்கடி மீளவாசிப்பும் தேவைப்படுகின்றன.",
    "கையெழுத்தின் பல பகுதிகள் தெளிவின்றிக் காணப்படுகின்றன; கவனமாக வாசித்த பின்னரும் பல சொற்களை அடையாளம் காண்பது கடினமாக உள்ளது.",
    "கையெழுத்தின் பெரும்பகுதி தெளிவின்றிக் காணப்படுகிறது; பெரும்பாலான சொற்களை உறுதியாக வாசிக்க இயலவில்லை.",
  ],
  low: "1 (மிகக் கடினம்)",
  high: "10 (மிக எளிது)",
};

export const LEGIBILITY_EN: ScoreQuestion = {
  ...LEGIBILITY,
  help:
    "How easily the letters and words can be read, separately from beauty. Score how easily the text reads as written: a letter you can read only because you know the passage counts against legibility.",
  low: "1 (hardest)",
  high: "10 (easiest)",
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

export const CRITERIA_INTRO = "மூன்று பிரிவுகளிலுள்ள அளவுகோல்களை வரிசையாக மதிப்பிடுங்கள். ஒவ்வொரு அளவுகோலுக்கும் பொருத்தமான மதிப்பீட்டு நிலையைத் தேர்ந்தெடுங்கள். மதிப்பிட வேண்டிய அம்சங்களை அறிய “கவனிக்க” என்பதைத் தட்டுங்கள்.";
export const CRITERIA_INTRO_EN = "Rate the criteria in the three groups in order. Select one rating for each criterion. Tap “Look for” to see what to assess.";

/** C7 inputs: the number of lines, and of line gaps with a problem. */
/**
 * C7 on the form: the rater sets the number of lines with − / +, then taps each line gap with a problem
 * ("1–2" is the gap between lines 1 and 2); the form counts the tapped gaps.
 */
export const LINE_GAPS = {
  lines: "வரிகளின் எண்ணிக்கை",
  fewer: "ஒரு வரி குறைவு",
  more: "ஒரு வரி கூடுதல்",
  affected: "பாதிக்கப்பட்ட வரி இடைவெளிகள்",
  tapGaps: "படத்தைப் பார்த்து, குறையுள்ள ஒவ்வொரு இடைவெளியையும் தட்டுங்கள் (1–2 = வரி 1-க்கும் வரி 2-க்கும் இடையே). குறை இல்லையெனில் எதையும் தட்ட வேண்டாம்.",
  count: (k: number, n: number) => `பாதிக்கப்பட்டவை: ${k} / ${n} இடைவெளிகள்`,
  oneLine: "ஒரே வரி: வரி இடைவெளி இல்லை.",
};
export const LINE_GAPS_EN: typeof LINE_GAPS = {
  lines: "Number of lines",
  fewer: "One line fewer",
  more: "One line more",
  affected: "Affected line gaps",
  tapGaps: "Look at the scan and tap each gap with a problem (1–2 = between lines 1 and 2). If there is none, tap nothing.",
  count: (k, n) => `${k} of ${n} gap${n === 1 ? "" : "s"} affected`,
  oneLine: "One line: there are no line gaps.",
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

/** One picture in a criterion's examples: a pilot-scan crop, or a team-drawn single fault. */
export interface TaExample {
  /** Under /public. */
  src: string;
  /** good: the stronger writer (green); weak: the weaker writer or the fault (red). */
  tone: "good" | "weak";
  /** A small square drawing (shown side by side), rather than a line of writing. */
  small?: boolean;
  /** Short name of what the picture shows: on a drawing's tag, or as the caption's title under a crop. */
  label?: string;
  labelEn?: string;
  /** Where to see it in this picture (it doesn't repeat the label, or the criterion's own guidance). */
  caption?: string;
  captionEn?: string;
}

/**
 * Example pictures for the criterion help, from "Akshara Tamil rating examples" v1.1 (7 Dec 2026: pilot scans of
 * 20 Nov 2026 and team drawings). Writer codes are left out: raters do not need them. O and L have no examples, so
 * the first impression is not anchored to a picture. D2 has no real weak example yet. The captions of the pictures added
 * in v1.1, and their Tamil, are the team's draft: two native Tamil raters and one expert still need to confirm each pick.
 * Rules that apply to every picture are already in the criterion's guidance, so they are not repeated here (`note`).
 */
export const EXAMPLES: Record<
  string,
  { intro: string; introEn: string; items: TaExample[]; note: string; noteEn: string }
> = {
  c1: {
    intro: "ஒரே சொல் (கௌரவித்தனர்), இரண்டு எழுத்தாளர்கள்; பின்னர் மூன்றாவது எழுத்தாளரின் ஒரு சொல்.",
    introEn: "The same word (கௌரவித்தனர்) by two writers, then one word by a third writer.",
    items: [
      {
        src: "/rubric-examples/ta/c1-good.webp",
        tone: "good",
        label: "ஒவ்வொரு எழுத்தும் தன் வடிவத்துடன்",
        labelEn: "Each letter keeps its own shape",
        caption: "கௌ-வின் சுழிகளும் ர, வி, த் ஆகியவையும் **முழுமையாகவும் தெளிவாகவும்** அமைந்துள்ளன.",
        captionEn: "The loops of கௌ, the ர, வி and the த் are all **complete and clearly formed**.",
      },
      {
        src: "/rubric-examples/ta/c1-weak.webp",
        tone: "weak",
        label: "சுழிகள் கலந்து எழுத்துகள் வடிவம் இழக்கின்றன",
        labelEn: "Loops run together, letters lose shape",
        caption: "ர, வி, த் ஆகியவற்றில் **தடித்த சுழிகள்**; எழுத்துகளின் பகுதிகள் நெருக்கப்பட்டுச் **சொல்லை அடையாளம் காண்பது கடினமாகிறது**.",
        captionEn: "**Heavy loops** in ர, வி and த், and parts of letters squeezed until **the word is hard to recognise**.",
      },
      {
        src: "/rubric-examples/ta/c1-weak-looks-like.webp",
        tone: "weak",
        label: "ஒரு எழுத்து வேறு எழுத்துப் போலத் தெரிகிறது",
        labelEn: "One letter looks like another",
        caption: "நண்பர்கள் என்ற சொல்லில் ர் **கூடுதல் சுழியுடன்** எழுதப்பட்டு **ந்** போல உள்ளது; சொல் நண்பந்கள் என வாசிக்கப்படுகிறது.",
        captionEn: "In நண்பர்கள், ர் has **an extra curl**, so it reads as **ந்** and the word as நண்பந்கள்.",
      },
    ],
    note: "",
    noteEn: "",
  },
  c2: {
    intro: "உண்மையான கையெழுத்து உதாரணங்களைத் தொடர்ந்து, க் என்ற எழுத்தில் ஒவ்வொரு குறைபாட்டையும் தனித்தனியாகக் காட்டும் மூன்று வரைபடங்கள் தரப்பட்டுள்ளன.",
    introEn: "Real handwriting examples, followed by three drawings of க், each illustrating a different fault.",
    items: [
      {
        src: "/rubric-examples/ta/c2-good.webp",
        tone: "good",
        label: "புள்ளி எழுத்தின் நடுப்பகுதிக்கு மேலே அமைந்துள்ளது",
        labelEn: "Pulli above the middle of its letter",
        caption: "நண்பர்கள் என்ற சொல்லில் ண், ர், ள் ஆகிய எழுத்துகளில் புள்ளி அதற்குரிய எழுத்தின் நடுப்பகுதிக்கு மேலே, **உள்ளே வெற்றிடமில்லாத சிறிய புள்ளியாக** அமைந்துள்ளது.",
        captionEn: "In நண்பர்கள், the pulli in ண், ர் and ள் is **a small solid dot** positioned above and close to its intended letter.",
      },
      {
        src: "/rubric-examples/ta/c2-good-irattai.webp",
        tone: "good",
        label: "இரட்டைக் கொம்பு அதற்குரிய எழுத்துக்கு அருகில் அமைந்துள்ளது",
        labelEn: "Irattai kombu (இரட்டைக் கொம்பு) close to its intended letter",
        caption: "சேர்ந்து என்ற சொல்லில் சே என்பதிலுள்ள இரட்டைக் கொம்புக்கும் ச என்ற எழுத்துக்கும் இடையே **குறைந்த இடைவெளியே** உள்ளது. எனவே, அந்தக் கொம்பு **ச என்ற எழுத்தைச் சேர்ந்தது என்பது தெளிவாகத் தெரிகிறது**.",
        captionEn: "In சேர்ந்து, **the small gap** between the irattai kombu and ச makes it clear that **the kombu belongs to ச**.",
      },
      {
        src: "/rubric-examples/ta/c2-good-otrai.webp",
        tone: "good",
        label: "ஒற்றைக் கொம்பு அதற்குரிய எழுத்துக்கு அருகில் அமைந்துள்ளது",
        labelEn: "Ottrai kombu (ஒற்றைக் கொம்பு) close to its intended letter",
        caption: "செய்து என்ற சொல்லில் செ என்பதிலுள்ள ஒற்றைக் கொம்பு ச என்ற எழுத்துக்கு அருகில், **அதன் இடப்புறத்தில்** அமைந்துள்ளது. எனவே, **அவை ஒரே எழுத்தாகத் தெளிவாகத் தோன்றுகின்றன**.",
        captionEn: "In செய்து, the ottrai kombu is positioned **just to the left of ச**, so **the components clearly form one letter**.",
      },
      {
        src: "/rubric-examples/ta/c2-weak.webp",
        tone: "weak",
        label: "புள்ளிக்குப் பதிலாக நீண்ட கோடு எழுதப்பட்டுள்ளது",
        labelEn: "Pulli drawn as a long stroke rather than a dot",
        caption: "நண்பர்கள் என்ற சொல்லில் **ண் என்ற எழுத்தின் மேலுள்ள புள்ளி** நீண்ட கோடாக எழுதப்பட்டுள்ளது. ர் என்ற எழுத்தில் புள்ளி விடுபட்டிருப்பதை இந்த அளவுகோலில் கணக்கிட வேண்டாம்.",
        captionEn: "In நண்பர்கள், **the pulli above ண்** is drawn as a long stroke. Do not count the missing pulli on ர் under this criterion.",
      },
      {
        src: "/rubric-examples/ta/c2-weak-irattai-gap.webp",
        tone: "weak",
        label: "இரட்டைக் கொம்புக்கும் அதற்குரிய எழுத்துக்கும் இடையே அதிக இடைவெளி காணப்படுகிறது",
        labelEn: "Excessive gap between the irattai kombu and its intended letter",
        caption: "சேர்ந்து என்ற சொல்லில் இரட்டைக் கொம்புக்கும் ச என்ற எழுத்துக்கும் இடையே **அதிக இடைவெளி** இருப்பதால், அந்தக் கொம்பு ச என்ற எழுத்தின் ஒரு பகுதியாகத் தோன்றாமல் **தனியாகத் தெரிகிறது**.",
        captionEn: "In சேர்ந்து, the gap between the irattai kombu and ச is **as wide as the spacing between separate letters**, making the kombu **appear detached**.",
      },
      {
        src: "/rubric-examples/ta/c2-weak-kombu-apart.webp",
        tone: "weak",
        label: "இருபகுதிக் குறியின் பகுதிகள் விலகியுள்ளன",
        labelEn: "Excessive separation between letter components",
        caption: "தொகுத்தனர் என்ற சொல்லில், தொ-வின் கொம்புக்கும் தா-வுக்கும் இடையிலான இடைவெளியால் **இரு பகுதிகளும் ஒரே எழுத்தாகத் தெரியவில்லை**. இதே எழுத்தாளர் **சென்று, செய்து** ஆகியவற்றிலும் இப்படியே எழுதுகிறார்.",
        captionEn: "In தொகுத்தனர், the gap between the kombu of தொ and the remaining components **makes them appear disconnected**. Similar spacing problems occur in **சென்று and செய்து**.",
      },
      {
        src: "/rubric-examples/ta/c2-weak-kombu-prev.webp",
        tone: "weak",
        label: "குறி முந்தைய எழுத்துடன் இணைந்துள்ளது",
        labelEn: "Vowel sign touching the preceding letter",
        caption: "ஏராளமானோர் என்ற சொல்லில், னோ-வின் இரட்டைக் கொம்பு மா-வைத் தொட்டு நிற்பதால், **அது மா-வுக்குரியது போலத் தெரிகிறது**.",
        captionEn: "In ஏராளமானோர், the irattai kombu of னோ touches மா, making it **appear associated with the wrong letter**.",
      },
      {
        src: "/rubric-examples/ta/c2-weak-hollow.webp",
        tone: "weak",
        label: "வெற்றுப் புள்ளி (வளையம்)",
        labelEn: "Hollow pulli",
        caption: "**ர், க், ன்** ஆகியவற்றில், திண்மையான புள்ளிகளுக்குப் பதிலாக.",
        captionEn: "In **ர், க் and ன்**, the pulli is drawn as a hollow circle rather than a solid dot.",
      },
      {
        src: "/rubric-examples/ta/c2-weak-side.webp",
        tone: "weak",
        label: "புள்ளி மெய்யெழுத்தின் நடுவுக்கு மேலே இல்லை",
        labelEn: "புள்ளி off to the side, with a gap",
        caption: "ர், ப் ஆகியவற்றின் புள்ளிகள் **வலப்புற மேல் பக்கமாக, இடைவெளியுடன்** இடப்பட்ட **சிறு கோடுகளாக** உள்ளன.",
        captionEn: "On ர் and ப், they are **short ticks** at the **upper right**.",
      },
      { src: "/rubric-examples/ta/c2-drawn-good.webp", small: true, tone: "good", label: "சரியான இடம்", labelEn: "Right place" },
      { src: "/rubric-examples/ta/c2-drawn-high.webp", small: true, tone: "weak", label: "மிக உயரத்தில்", labelEn: "Too high" },
      { src: "/rubric-examples/ta/c2-drawn-hollow.webp", small: true, tone: "weak", label: "வெற்றுப் புள்ளி", labelEn: "Hollow" },
    ],
    note: "",
    noteEn: "",
  },
  c3: {
    intro: "ஒரே சொற்கள், இரண்டு எழுத்தாளர்கள்; பின்னர் மூன்றாவது எழுத்தாளரின் ஒரு சொல்; கடைசியாக க்-இல் ஒரு குறையை மட்டும் காட்டும் வரைபடம்.",
    introEn: "The same words by two writers, then a word by a third writer, and a drawing on க் that shows one fault on its own.",
    items: [
      {
        src: "/rubric-examples/ta/c3-good.webp",
        tone: "good",
        label: "ஒவ்வொரு வகை எழுத்தும் ஒரே அளவு",
        labelEn: "Letters of each kind keep one size",
        caption: "வரி முழுவதும் உடற்பகுதிகளின் உயரம் மாறவில்லை; **கீழ் நீட்சிகள் குறுகியவை**.",
        captionEn: "Bodies hold their height along the line, and **tails stay short**.",
      },
      {
        src: "/rubric-examples/ta/c3-weak.webp",
        tone: "weak",
        label: "எழுத்தளவு திடீரென மாறுகிறது",
        labelEn: "Letters jump in size",
        caption: "ஔவையாரின் என்ற சொல்லில் **ஔ-வின் இரு பகுதிகளும் அருகிலுள்ள எழுத்துகளைவிட ஏறத்தாழ இரு மடங்கு உயரம்**; கீழ் நீட்சிகள் **வரிக்குக் கீழே நீண்டு இறங்குகின்றன**.",
        captionEn: "In ஔவையாரின், **both parts of ஔ are about twice the height** of the letters around them, and **tails drop far below the line**.",
      },
      {
        src: "/rubric-examples/ta/c3-weak-kombu-tall.webp",
        tone: "weak",
        label: "கொம்பு மெய்யெழுத்தைவிட மிக உயரம்",
        labelEn: "கொம்பு too tall for its consonant",
        caption: "சென்று என்ற சொல்லில், செ-வின் கொம்பு **ச-வைவிட ஏறத்தாழ இரு மடங்கு** உயரம்.",
        captionEn: "In சென்று, the கொம்பு of செ is **almost twice the height of ச**.",
      },
      { src: "/rubric-examples/ta/c3-drawn-large.webp", small: true, tone: "weak", label: "மிகப் பெரிய புள்ளி", labelEn: "புள்ளி too large for its consonant" },
    ],
    note: "",
    noteEn: "",
  },
  c8: {
    intro: "ஒரே சொற்கள், இரண்டு எழுத்தாளர்கள்; பின்னர் வேறு இரண்டு எழுத்தாளர்களின் சொற்கள்.",
    introEn: "The same words by two writers, then words by two more writers.",
    items: [
      {
        src: "/rubric-examples/ta/c8-good.webp",
        tone: "good",
        label: "சீரான, தூய்மையான கோடுகள்",
        labelEn: "Steady, clean strokes",
        caption: "**ஒவ்வொரு எழுத்தும் ஒருமுறை மட்டுமே** எழுதப்பட்டுள்ளது.",
        captionEn: "**Each letter is written once.**",
      },
      {
        src: "/rubric-examples/ta/c8-weak.webp",
        tone: "weak",
        label: "மேல் எழுதுதல்",
        labelEn: "Overwriting",
        caption: "**தொகுத்தனர், மோசமாக** ஆகிய சொற்களில்; ஒரு கீழ் நீட்சி **அடுத்த வரிக்குள் நீள்கிறது**.",
        captionEn: "In **தொகுத்தனர் and மோசமாக**, and a tail **overshoots into the next line**.",
      },
      {
        src: "/rubric-examples/ta/c8-weak-blot.webp",
        tone: "weak",
        label: "கறையாகும் வரை மேல் எழுதப்பட்டுள்ளது",
        labelEn: "Word scribbled into a blot",
        caption: "**ஒழுங்குபடுத்தினர்** என்ற சொல்லின் தொடக்கம்; அதன் பின் சொல் தொடர்கிறது.",
        captionEn: "The start of **ஒழுங்குபடுத்தினர்**; the word then carries on after the blot.",
      },
      {
        src: "/rubric-examples/ta/c8-weak-scribble.webp",
        tone: "weak",
        label: "கிறுக்கி மேலே மீண்டும் எழுதப்பட்டுள்ளது",
        labelEn: "Scribbled over and rewritten above",
        caption: "வரியின் முடிவில் **ஔவையாரின்**; மீண்டும் எழுதிய சொல் **வரிகளுக்கிடையே நெருக்கப்பட்டுள்ளது**.",
        captionEn: "**ஔவையாரின்** at the end of the line; the rewritten word is **squeezed between the lines**.",
      },
    ],
    note: "",
    noteEn: "",
  },
  c4: {
    intro: "தூசி படிந்த எஃகு அலமாரிகளை என்ற சொற்களை இருவர் எழுதிய உதாரணங்களும், மூன்றாமவர் எழுதிய ஒரு சொல்லும் தரப்பட்டுள்ளன.",
    introEn: "The same words (தூசி படிந்த எஃகு அலமாரிகளை) written by two different writers, followed by one word written by a third writer.",
    items: [
      {
        src: "/rubric-examples/ta/c4-good.webp",
        tone: "good",
        label: "சொல்லுக்குள் சீரான இடைவெளி",
        labelEn: "Consistent spacing within words",
        caption: "**ஒவ்வொரு சொல்லிலுமுள்ள எழுத்துகள் ஒரே சொல்லுக்குரியவையாகத் தெளிவாகத் தெரிகின்றன**.",
        captionEn: "**The letters within each word are clearly grouped together.**",
      },
      {
        src: "/rubric-examples/ta/c4-weak-split.webp",
        tone: "weak",
        label: "சொல் தேவையின்றிப் பிரிந்து தோன்றுகிறது",
        labelEn: "Unintended split within a word",
        caption: "**படிந்த** என்ற சொல்லுக்குள் அதிக இடைவெளி இருப்பதால், அது **ப + டிந்த** என இரண்டு தனிச் சொற்களைப் போலத் தோன்றுகிறது.",
        captionEn: "An excessive gap within **படிந்த** makes it appear as two separate words: **ப + டிந்த**.",
      },
      {
        src: "/rubric-examples/ta/c4-weak-crushed.webp",
        tone: "weak",
        label: "எழுத்துகள் ஒட்டியுள்ளன",
        labelEn: "Letters crushed together",
        caption: "**புத்தகங்களை** என்ற சொல் முழுவதும்.",
        captionEn: "Throughout **புத்தகங்களை**.",
      },
    ],
    note: "",
    noteEn: "",
  },
  c5: {
    intro: "ஒரே ஐந்து சொற்கள், இரண்டு எழுத்தாளர்கள்; பின்னர் வேறு இரண்டு எழுத்தாளர்களின் வரிகள்.",
    introEn: "The same five words by two writers, then lines by two more writers.",
    items: [
      {
        src: "/rubric-examples/ta/c5-good.webp",
        tone: "good",
        label: "சீரான சொல் இடைவெளிகள்",
        labelEn: "Steady word gaps",
        caption: "நான்கு இடைவெளிகளும் **ஏறத்தாழ ஒரே அகலம்**.",
        captionEn: "All four gaps are **about the same width**.",
      },
      {
        src: "/rubric-examples/ta/c5-weak.webp",
        tone: "weak",
        label: "சொல் இடைவெளிகள் பெரிதும் மாறுகின்றன",
        labelEn: "Word gaps vary a lot",
        caption: "கடைசி இரண்டு இடைவெளிகள் முதலாவதைவிட **ஏறத்தாழ இரு மடங்கு அகலம்**; வரி **தனித்தனித் தீவுகளாகப் பிரிகிறது**.",
        captionEn: "The last two gaps are **about twice as wide** as the first, so **the line falls apart into islands**.",
      },
      {
        src: "/rubric-examples/ta/c5-weak-runon-1.webp",
        tone: "weak",
        label: "சொற்கள் இடைவெளியின்றி இணைந்துள்ளன",
        labelEn: "Words run together",
        caption: "**அவற்றைப் பாதுகாக்க** (வரி 1), **எடுத்துச் சென்று** (வரி 2). **இணைந்த ஒவ்வொரு சொல் இணையும் ஒரு குறையிடம்.**",
        captionEn: "**அவற்றைப் பாதுகாக்க** (line 1) and **எடுத்துச் சென்று** (line 2). **Each joined pair is one problem place.**",
      },
      {
        src: "/rubric-examples/ta/c5-weak-runon-2.webp",
        tone: "weak",
        caption: "**பாதுகாக்கமுயன்றனர்** என ஒரே சொல்லாக; அதே வரியின் **மற்ற இடைவெளிகள் அகலமாக** உள்ளதால் இரு வகையிலும் ஒழுங்கு குலைகிறது.",
        captionEn: "Written as **பாதுகாக்கமுயன்றனர்**, while **the other gaps in the line are wide**, so the rhythm breaks both ways.",
      },
    ],
    note: "",
    noteEn: "",
  },
  c6: {
    intro: "இரண்டு எழுத்தாளர்கள் எழுதிய அதே வரிகள்; பின்னர் மூன்றாவது எழுத்தாளரின் வரிகள். முதல் இரண்டு படங்களிலுள்ள சிவப்புக் கோடு, முதல் வரியின் தொடக்கத்தில் ஆய்வுக் குழு வரைந்த நேர்க்கோடு; **அது கையெழுத்தின் பகுதி அல்ல.**",
    introEn: "The same lines by two writers, then lines by a third writer. The red dashed line in the first two is a level guide the team drew under the start of the first line; **it is not part of the handwriting.**",
    items: [
      {
        src: "/rubric-examples/ta/c6-good.webp",
        tone: "good",
        label: "நேரான வரிகள்",
        labelEn: "Level lines",
        caption: "ஒவ்வொரு வரியும் **சிவப்புக் கோட்டை ஒட்டிச்** செல்கிறது.",
        captionEn: "Each line runs **along the red guide**.",
      },
      {
        src: "/rubric-examples/ta/c6-weak.webp",
        tone: "weak",
        label: "வரிகள் மேலே ஏறுகின்றன",
        labelEn: "Lines climb",
        caption: "எழுத்துகள் நேர்த்தியாக இருந்தாலும், ஒவ்வொரு வரியும் சிவப்புக் கோட்டிலிருந்து **வலப்பக்கம் சுமார் 4°** விலகுகிறது.",
        captionEn: "The letters are neat, but **every line** ends about **4° above the guide**.",
      },
      {
        src: "/rubric-examples/ta/c6-weak-bounce.webp",
        tone: "weak",
        label: "சொற்கள் மேலும் கீழும் நகர்கின்றன",
        labelEn: "Words rise and fall",
        caption: "வரி 1-இன் முடிவில் **நூலகத்திற்குள்** மேலே எழுகிறது; வரி 2-இன் தொடக்கத்தில் **மழைநீர்** அடுத்த சொற்களைவிட உயரத்தில் உள்ளது.",
        captionEn: "At the end of line 1, **நூலகத்திற்குள்** rises; at the start of line 2, **மழைநீர்** sits higher than the words after it.",
      },
    ],
    note: "",
    noteEn: "",
  },
  c7: {
    intro: "இரண்டு எழுத்தாளர்களின் வரிகள்; பின்னர் வேறு இரண்டு எழுத்தாளர்களின் வரி முடிவுகள்.",
    introEn: "Lines by two writers, then line ends by two more writers.",
    items: [
      {
        src: "/rubric-examples/ta/c7-good.webp",
        tone: "good",
        label: "சீரான வரி இடைவெளிகள்",
        labelEn: "Even line gaps",
        caption: "**எதுவும் அடுத்த வரியைத் தொடவில்லை**; வரி நிறைந்ததும் **சொல் அடுத்த வரிக்குச் செல்கிறது**.",
        captionEn: "**Nothing touches the next line**, and **words move to the next line** when a line is full.",
      },
      {
        src: "/rubric-examples/ta/c7-weak.webp",
        tone: "weak",
        label: "நெருக்கப்பட்ட வரிகள்; வால்கள் அடுத்த வரியைத் தொடுகின்றன",
        labelEn: "Squeezed lines, tails touch the next line",
        caption: "சொற்கள் **வலது ஓரத்தில் நெருக்கப்பட்டுள்ளன**; இடம் போதாத எழுத்துகள் **வரிக்கு மேலே** சேர்க்கப்பட்டுள்ளன.",
        captionEn: "Words are **squeezed against the right edge**, and letters that did not fit are **added above the line**.",
      },
      {
        src: "/rubric-examples/ta/c7-weak-edge-1.webp",
        tone: "weak",
        label: "சொல் ஓரத்தில் நெருக்கப்பட்டுள்ளது",
        labelEn: "Word crushed against the edge",
        caption: "வரி 5-இன் கடைசிச் சொல் **தொகுத்தனர்**, அடுத்த வரிக்குச் செல்லவில்லை. **இதை இந்த வரிக்கு மேலுள்ள இடைவெளியில் எண்ணுங்கள்.**",
        captionEn: "**தொகுத்தனர்**, the last word of line 5, did not move to the next line. **Count it on the gap above this line.**",
      },
      {
        src: "/rubric-examples/ta/c7-weak-edge-2.webp",
        tone: "weak",
        caption: "வரி 4-இன் முடிவில் **ஏராளமானோர்**; அதன் எழுத்துகள் **குறுகி மேலே ஏறுகின்றன**.",
        captionEn: "**ஏராளமானோர்** at the end of line 4; its letters are **narrowed and rising**.",
      },
    ],
    note: "",
    noteEn: "",
  },
  d1: {
    intro: "முழுப் பந்திகள், சிறிதாக: முதலில் பந்தியை இப்படிப் பார்க்க வேண்டும்.",
    introEn: "Whole paragraphs, shown small, as you should first see the paragraph.",
    items: [
      {
        src: "/rubric-examples/ta/d1-good.webp",
        tone: "good",
        label: "சீரானது",
        labelEn: "Even",
        caption: "**மெல்லிய** எழுத்து; கருமையான அல்லது வெளிறிய திட்டுகள் இல்லை.",
        captionEn: "**Light** writing, with no darker or fainter patches.",
      },
      {
        src: "/rubric-examples/ta/d1-dark-even.webp",
        tone: "good",
        label: "கருமையானது, ஆனால் சீரானது",
        labelEn: "Dark but even",
        caption: "**இங்கு மதிப்பெண் குறைக்கப்படுவதில்லை**: பந்தி முழுவதும் ஒரே அளவு கருமை.",
        captionEn: "**Not marked down here**: it is equally dark throughout.",
      },
      {
        src: "/rubric-examples/ta/d1-weak.webp",
        tone: "weak",
        label: "திட்டுத்திட்டானது",
        labelEn: "Patchy",
        caption: "மெல்லிய கோடுகளுடன் **மேல் எழுதிய கருமையான முடிச்சுகள்** கலந்துள்ளன. (தெளிவாக அடிக்கப்பட்ட வரி கணக்கில் இல்லை.)",
        captionEn: "Thin strokes mixed with **dark overwritten knots**. (The cleanly crossed-out line is not counted.)",
      },
      {
        src: "/rubric-examples/ta/d1-weak-blot.webp",
        tone: "weak",
        label: "ஒரு கருமையான திட்டு",
        labelEn: "One dark patch",
        caption: "மெல்லிய, சீரான எழுத்தில் வரி 5-இல் (**ஒழுங்குபடுத்தினர்**) ஒரு கறை மட்டும் தனித்துத் தெரிகிறது. முந்தைய பந்தியைவிட மிதமானது: **ஒன்றிரண்டு இடங்கள் மட்டும்**, பந்தி முழுவதும் அல்ல.",
        captionEn: "Light, even writing with one blot in line 5 (**ஒழுங்குபடுத்தினர்**) that stands out. Milder than the patchy paragraph: **one or two spots, not patchy throughout**.",
      },
    ],
    note: "",
    noteEn: "",
  },
  d2: {
    intro: "ஒரே பந்தியில் உள்ள நண்பர்கள் (வரி 1), நண்பர்களின் (வரி 7).",
    introEn: "நண்பர்கள் (line 1) and நண்பர்களின் (line 7) from one paragraph.",
    items: [{ src: "/rubric-examples/ta/d2-good.webp", tone: "good", label: "இரண்டு இடங்களிலும் ஒரே முறை", labelEn: "Same way both times" }],
    note: "",
    noteEn: "",
  },
};

export const PROBLEM_MAP_NOTE =
  "Count each problem once. Use a second criterion only if the same spot also shows a genuinely different problem. Overall aesthetics and Legibility are overall judgements, so they may reflect any problem.";

export const TIE_BREAKS: string[] = [
  "A sign displaced from its own consonant → Pulli and vowel-sign placement; the same sign colliding with the next line → Line spacing.",
  "A distorted letter that reads as another → Letter formation; a different letter written correctly → not rated (team copy check).",
  "The size of a கொம்பு or புள்ளி relative to its consonant → Letter size and proportion; its position and which consonant it belongs to → Pulli and vowel-sign placement.",
  "One overwritten letter → Stroke neatness; a whole stretch that looks darker → Paragraph texture.",
  "A letter that is wrong once → Letter formation; a letter that is correct but written differently each time → Consistency of style.",
  "A steady lean → not a fault; a changing lean or a sloping line → Line alignment.",
  "Whether a letter can be read → Legibility.",
];

/** The problem table, its note and the tie-breaks in Tamil (draft translation; a native Tamil reviewer must check them). */
export const PROBLEM_MAP_TA: { problem: string; code: string }[] = [
  { problem: "எழுத்தின் ஒரு பகுதி விடுபட்டுள்ளது, அல்லது வளைவு அல்லது சுழி நெருக்கப்பட்டு அல்லது சிதைந்து எழுத்து வேறு எழுத்துப் போலத் தோன்றத் தொடங்குகிறது (ண → ன, ல → வ, ழ → ம), அல்லது கூடுதல் கோடு அல்லது வளைவு சேர்க்கப்பட்டுள்ளது", code: "C1" },
  { problem: "புள்ளி வெற்றாக உள்ளது, மெய்யெழுத்தைத் தொடுகிறது, அல்லது அதிலிருந்து விலகுகிறது", code: "C2" },
  { problem: "உயிர்க்குறி (கொம்பு, அரவு/கால், கொக்கி, உ/ஊ குறிகள்) தவறான மெய்யெழுத்துக்கு அருகில் உள்ளது, அல்லது கொ, கோ, கௌ-வின் இரு பகுதிகளும் விலகியுள்ளன", code: "C2" },
  { problem: "எழுத்து உடற்பகுதியின் உயரம் மாறுகிறது, அல்லது கு, கூ-வின் வால்கள், கீ-யின் சுழி, கெ-வின் கொம்பு உடற்பகுதிக்கு ஏற்றதைவிட மிக நீளமாக, மிகக் குறுகியதாக அல்லது நசுங்கியதாக உள்ளன, அல்லது புள்ளி மெய்யெழுத்துக்கு மிகப் பெரியதாக உள்ளது", code: "C3" },
  { problem: "எழுத்து மேல் எழுதப்பட்டுள்ளது, கோடு நடுங்குகிறது, மீண்டும் வரையப்பட்டுள்ளது அல்லது அளவுக்கு மீறி நீள்கிறது, அல்லது கறை அல்லது தேவையற்ற குறி உள்ளது", code: "C8" },
  { problem: "சொல்லினுள் எழுத்துகள் தொடுகின்றன அல்லது நெருங்குகின்றன, அல்லது ஒரு சொல் பிரிந்தது போலத் தோன்றும் அளவுக்கு இடைவெளி அகலமாக உள்ளது (மெய்யெழுத்தும் அதன் குறிகளும் ஒரே அலகு)", code: "C4" },
  { problem: "இரு சொற்கள் ஒன்றோடொன்று இணைகின்றன, அல்லது ஒரு சொல் இடைவெளி மற்றவற்றைவிட மிக அகலமாக உள்ளது", code: "C5" },
  { problem: "எழுத்து உடற்பகுதிகள் வரிக்கு மேலே எழுகின்றன அல்லது கீழே இறங்குகின்றன, வரி ஏறுகிறது, இறங்குகிறது அல்லது அலைகிறது, அல்லது சாய்வு சொல்லுக்குச் சொல் மாறுகிறது", code: "C6" },
  { problem: "ஒரு வரியின் வால், சுழி அல்லது குறி அடுத்த வரியைத் தொடுகிறது, இரு வரிகள் நெருக்கப்பட்டுள்ளன, வரி இடைவெளி தெளிவாக அகலமாக அல்லது குறுகலாக உள்ளது, அல்லது வரித் தொடக்கம் உள்ளே அல்லது வெளியே நகர்கிறது", code: "C7" },
  { problem: "சில சொற்கள் அல்லது வரிகள் மற்றவற்றைவிட மிகக் கருமையாக அல்லது வெளிறியதாகத் தெரிகின்றன (அதிக அழுத்தம், ஒரு பகுதியில் தடித்த மீள்வரைவு, வெளிறிய தொடர்), இதனால் பந்தி திட்டுத்திட்டாகத் தெரிகிறது", code: "D1" },
  { problem: "ஒரே எழுத்து இரண்டு அல்லது அதற்கு மேற்பட்ட முறைகளில் எழுதப்பட்டுள்ளது, ஒரே வகை எழுத்துகளில் சிலவற்றில் மட்டும் சுழி உள்ளது, அல்லது கோட்டு முடிவுகளின் பாணி மாறுகிறது (கொக்கி, மழுங்கல், சுண்டல்)", code: "D2" },
  { problem: "எழுத்து, புள்ளி அல்லது உயிர்க்குறி விடுபட்டுள்ளது அல்லது கூடுதலாக உள்ளது, அல்லது வேறு எழுத்து சரியாக எழுதப்பட்டுள்ளது", code: "மதிப்பிடப்படாது (குழு நகல் சரிபார்ப்பு)" },
  { problem: "ஒரு கோட்டால் சுத்தமாக அடித்து மீண்டும் எழுதிய சொல்", code: "குறையல்ல" },
  { problem: "கறையாகும் வரை கிறுக்கப்பட்ட சொல்", code: "C8" },
];

export const PROBLEM_MAP_NOTE_TA =
  "ஒவ்வொரு குறையையும் ஒருமுறை மட்டும் கணக்கிடுங்கள். அதே இடத்தில் உண்மையிலேயே வேறுபட்ட குறையும் இருந்தால் மட்டுமே இரண்டாவது அளவுகோலைப் பயன்படுத்துங்கள். ஒட்டுமொத்த அழகும் வாசிப்புத் தெளிவும் பந்தி முழுவதையும் பார்த்து வழங்கும் மதிப்பீடுகள்; எனவே அவை எந்தக் குறையையும் பிரதிபலிக்கலாம்.";

export const TIE_BREAKS_TA: string[] = [
  "தன் மெய்யெழுத்திலிருந்து விலகிய குறி → புள்ளி, உயிர்க்குறி அமைவு; அதே குறி அடுத்த வரியுடன் மோதினால் → வரி இடைவெளி.",
  "வேறு எழுத்துப் போல வாசிக்கப்படும் சிதைந்த எழுத்து → எழுத்து வடிவம்; சரியாக எழுதப்பட்ட வேறு எழுத்து → மதிப்பிடப்படாது (குழு நகல் சரிபார்ப்பு).",
  "மெய்யெழுத்துடன் ஒப்பிடுகையில் கொம்பு அல்லது புள்ளியின் அளவு → அளவும் விகிதமும்; அதன் இடமும் அது எந்த மெய்யெழுத்துக்குரியது என்பதும் → புள்ளி, உயிர்க்குறி அமைவு.",
  "மேல் எழுதிய ஒரு எழுத்து → கோடுகளின் நேர்த்தி; கருமையாகத் தெரியும் ஒரு முழுப் பகுதி → அடர்த்திச் சீர்மை.",
  "ஒருமுறை தவறாக எழுதிய எழுத்து → எழுத்து வடிவம்; சரியாக இருந்தும் ஒவ்வொரு முறையும் வேறு விதமாக எழுதிய எழுத்து → நடை ஒருமைப்பாடு.",
  "நிலையான சாய்வு → குறையல்ல; மாறும் சாய்வு அல்லது சரியும் வரி → வரி ஒழுங்கும் சாய்வும்.",
  "எழுத்தை வாசிக்க முடிகிறதா → வாசிப்புத் தெளிவு.",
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
