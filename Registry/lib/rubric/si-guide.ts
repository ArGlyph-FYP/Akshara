/**
 * Sinhala criterion guide: what opens when a rater taps "බලන්න" next to a criterion (pilot feedback, Dec 2026:
 * readers found words such as වලිග, ප්‍රධාන කොටස, ඇස and A7 hard to follow from text alone).
 *
 * - Example crops are the Stronger / Weaker pairs already in "Rubric for Sinhala Scripts – Sinhala version v2"
 *   (pilot writers W01–W17), exported to public/rubric/si/*.webp. Captions are the rubric's own captions.
 * - Term meanings (`terms`) are a FIRST DRAFT written for the app: a native reader must proofread them, and they
 *   should go into the rubric document too, so the paper and the app say the same thing.
 * - A8b has no example yet (same gap as the rubric document).
 */

export const GUIDE_VERSION = "si-guide-1";

export interface GuideTerm {
  term: string;
  meaning: string;
}

export interface GuideShot {
  src: string;
  w: number;
  h: number;
}

export interface GuideExample {
  title: string;
  /** The same word(s) written well and less well (usually by two writers). */
  stronger?: { shots: GuideShot[]; note: string };
  weaker?: { shots: GuideShot[]; note: string };
  /** Reference images with no Stronger / Weaker pair (A5 "signs to look at", A8a steady-slant note). */
  plain?: { shot: GuideShot; note: string }[];
}

export interface CriterionGuide {
  terms: GuideTerm[];
  examples: GuideExample[];
  /** Shown when a criterion has no example yet. */
  pending?: string;
}

/** Section labels of the guide panel. */
export interface GuideUi {
  terms: string;
  lookFor: string;
  examples: string;
  stronger: string;
  weaker: string;
  options: string;
  zoom: string;
  close: string;
}

export const GUIDE_UI: GuideUi = {
  terms: "වචනවල තේරුම",
  lookFor: "බලන්නේ කුමක්ද",
  examples: "උදාහරණ",
  stronger: "වඩා හොඳ",
  weaker: "දුර්වල",
  options: "විකල්ප",
  zoom: "විශාල කර බැලීමට රූපය tap කරන්න",
  close: "වසන්න",
};

const img = (name: string, w: number, h: number): GuideShot => ({ src: `/rubric/si/${name}.webp`, w, h });

const TERM_SANDHI: GuideTerm = { term: "සන්ධි", meaning: "අකුරේ කොටස් දෙකක් හෝ වක්‍ර දෙකක් එකට එකතු වන තැන." };
const TERM_INNER: GuideTerm = { term: "ඇතුළත ඉඩ", meaning: "අකුරේ වළල්ලක් හෝ ඇසක් ඇතුළත ඇති හිස් (සුදු) ඉඩ." };
const TERM_BODY: GuideTerm = {
  term: "ප්‍රධාන කොටස (main body)",
  meaning: "අකුරේ වටකුරු පාදම කොටස; පේළිය මත පිහිටන, අකුරේ මැද කොටස. උස සසඳන්නේ මෙයට සාපේක්ෂවයි.",
};

export const SI_GUIDE: Record<string, CriterionGuide> = {
  a1: {
    terms: [
      { term: "ඇස", meaning: "අකුරක ඇති කුඩා රවුම් කොටස (උදා: ග සහ හ අකුරු ආරම්භ වන කුඩා රවුම)." },
      { term: "වළල්ල", meaning: "අකුරේ වටකුරු රේඛාවකින් වට වූ කොටස. සමහර අකුරුවල එය වැසී ඇත; සමහර අකුරුවල නිර්මාණය අනුවම විවෘතයි." },
      { term: "ගැටය", meaning: "රේඛාව තමා හරහාම ගොස් සාදන කුඩා ගැට වැනි කොටස." },
      { term: "කොක්ක / හැරවුම", meaning: "රේඛාව නැමී ආපසු හැරෙන කෙටි කොටස (කොක්කක් වැනි)." },
      TERM_SANDHI,
    ],
    examples: [
      {
        title: "එකම වචන දෙක (ගමක, සිංහල) ලියන්නන් දෙදෙනෙකුගෙන්",
        stronger: {
          shots: [img("a1-good-gamaka", 297, 111), img("a1-good-sinhala", 367, 164)],
          note: "සෑම අකුරකම ඇස, වළලු සහ කොක්ක සම්පූර්ණයෙන් ඇඳ ඇත.",
        },
        weaker: {
          shots: [img("a1-weak-gamaka", 364, 140), img("a1-weak-sinhala", 496, 211)],
          note: "රතු රවුම: ග සහ හ අකුරුවල ආරම්භක ඇස ඇඳ නැත; ඉතිරිව ඇත්තේ වක්‍රය පමණි.",
        },
      },
    ],
  },
  a2: {
    terms: [
      { term: "වක්‍ර", meaning: "අකුරේ වටකුරු, නැමුණු රේඛා." },
      { term: "පළල", meaning: "අකුරේ වම් කෙළවරේ සිට දකුණු කෙළවරට ඇති දුර. අකුර පටු වී (තෙරපී) හෝ පළලට ඇදී නොතිබිය යුතුය." },
      TERM_SANDHI,
      { term: "සමබරතාව", meaning: "අකුරේ වටකුරු කොටස් එකිනෙකට ගැළපෙන ප්‍රමාණයෙන් තිබීම; එක් කොටසක් අනෙක් ඒවාට වඩා බොහෝ විශාල හෝ බර නොවීම." },
      TERM_INNER,
    ],
    examples: [
      {
        title: "වක්‍රවල හැඩය (ඌවේ)",
        stronger: { shots: [img("a2-curves-good", 365, 179)], note: "වක්‍ර වටකුරු සහ පිරුණුයි." },
        weaker: { shots: [img("a2-curves-weak", 433, 179)], note: "වක්‍ර පැතලි සහ අසමානයි." },
      },
      {
        title: "අකුර ඇතුළත ඉඩ (ගමක)",
        stronger: { shots: [img("a2-inner-good", 550, 165)], note: "ඇතුළත ඉඩ විවෘත සහ ඒකාකාරීයි." },
        weaker: { shots: [img("a2-inner-weak", 500, 168)], note: "ඇතුළත ඉඩ හිර වී හෝ පිරී ඇත." },
      },
      {
        title: "අකුරේ පළල (ගමක)",
        stronger: { shots: [img("a2-width-good", 582, 169)], note: "අකුරු ස්වාභාවික පළල රකියි." },
        weaker: { shots: [img("a2-width-weak", 484, 170)], note: "අකුරු පටු වී ඇත." },
      },
    ],
  },
  a3: {
    terms: [
      TERM_BODY,
      { term: "ඉහළට යන කොටස්", meaning: "ප්‍රධාන කොටසට ඉහළින් නැඟී යන අකුරේ රේඛා." },
      {
        term: "වලිග",
        meaning:
          "ප්‍රධාන කොටසට පහළින් (පේළියට පහළට) යන අකුරේ රේඛා. පහත “සමානුපාතය” උදාහරණයේ කොළ ඉරිවලට පහළින්, අළු කඩ ඉර දෙසට යන කොටස් වලිග වේ.",
      },
      { term: "සමානුපාතික", meaning: "ප්‍රධාන කොටසට සාපේක්ෂව ඉතා දිග හෝ ඉතා කෙටි නොවී, ගැළපෙන ප්‍රමාණයෙන් තිබීම." },
    ],
    examples: [
      {
        title:
          "ප්‍රමාණය: එකම ලියන්නාගේ ඡේදයේ මුල, මැද සහ පසු කොටසින් ගත් එකම වචන තුන (ප්‍රධාන කොටසින් පමණක් සෑදූ අකුරු). කොළ ඉරි: පළමු වචනයේ ප්‍රධාන කොටස.",
        stronger: { shots: [img("a3-size-good", 784, 138)], note: "වචන තුනේම ප්‍රධාන කොටසේ උස එක හා සමානයි." },
        weaker: { shots: [img("a3-size-weak", 948, 150)], note: "ප්‍රධාන කොටසේ උස වචනයෙන් වචනයට වෙනස් වේ." },
      },
      {
        title:
          "සමානුපාතය: වලිග සහිත වචන හතරක්. කොළ ඉරි: ලියන්නාගේ සාමාන්‍ය ප්‍රධාන කොටස; අළු කඩ ඉර: වලිග සාමාන්‍යයෙන් අවසන් වන තැන.",
        stronger: { shots: [img("a3-tails-good", 1173, 182)], note: "වලිග ප්‍රධාන කොටසට සමානුපාතිකයි." },
        weaker: { shots: [img("a3-tails-weak", 1258, 326)], note: "වලිග ප්‍රධාන කොටසට සාපේක්ෂව ඉතා දිගයි." },
      },
    ],
  },
  a4: {
    terms: [
      { term: "පේළිය සෘජු වීම", meaning: "කඩදාසියේ රේඛා නැති වුවද, එක් පේළියක් වමේ සිට දකුණට ඉහළ හෝ පහළ නොයා කෙළින් ගමන් කිරීම." },
      { term: "පාදක රේඛාව", meaning: "ප්‍රධාන කොටසේ පහළ කෙළවර දිගේ යන මනඃකල්පිත ඉර; අකුරු “සිටින” ඉර." },
      TERM_BODY,
      { term: "ඇස් රේඛාව", meaning: "ඇසක් ඇති අකුරුවල ඇස් පිහිටන මනඃකල්පිත ඉර. ඇසක් නැති අකුරු ප්‍රධාන කොටස අනුව පමණක් බලන්න." },
    ],
    examples: [
      {
        title: "එකම පාඨයේ පළමු පේළි තුන, ලියන්නන් දෙදෙනෙකුගෙන්",
        stronger: { shots: [img("a4-good", 1400, 236)], note: "පේළි සෘජුයි; අකුරු එකම මට්ටමක සිටියි." },
        weaker: { shots: [img("a4-weak", 1400, 243)], note: "පේළි දකුණු පැත්තට යන විට ඉහළට ඇල වේ." },
      },
    ],
  },
  a5: {
    terms: [
      { term: "පිලි සහ ලකුණු", meaning: "අකුරට එකතු කරන ලකුණු: ඇලපිල්ල, ඉස්පිල්ල, පාපිල්ල, කොම්බුව, හල් කිරීම, යංශය, රකාරාංශය ආදිය." },
      { term: "පාවී", meaning: "ලකුණ අකුරෙන් ඈත් වී, තනිව පාවෙන්නාක් මෙන් පිහිටීම." },
      { term: "හිර වී", meaning: "ලකුණ අකුරට ඉතා ළං වී, අකුර සමඟ තද වී හෝ මිශ්‍ර වී තිබීම." },
      { term: "දිගු / කෙටි පිලි", meaning: "උදා: කි / කී, කු / කූ, කෙ / කේ. දිගු ආකාරය කෙටි ආකාරයෙන් පැහැදිලිව වෙනස්ව පෙනිය යුතුය." },
    ],
    examples: [
      {
        title: "බැලිය යුතු ලකුණු (හොඳින් ලියූ උදාහරණ)",
        plain: [
          { shot: img("a5-look-kombuva", 403, 165), note: "කොම්බුව" },
          { shot: img("a5-look-two-kombu-ispilla", 768, 163), note: "කොම්බු දෙක, ඉස්පිල්ල" },
          { shot: img("a5-look-kombuva-hal", 345, 181), note: "කොම්බුව සහ හල් කිරීම" },
        ],
      },
      {
        title: "එකම වචන දෙක (ඍතුවේ, ඌවේ) ලියන්නන් දෙදෙනෙකුගෙන්",
        stronger: {
          shots: [img("a5-good-ruthuwe", 400, 191), img("a5-good-oowe", 294, 191)],
          note: "කොම්බුව සහ “වේ” හි හල් ලකුණ සම්පූර්ණව, අකුරට සමානුපාතිකව ලියා ඇත.",
        },
        weaker: {
          shots: [img("a5-weak-ruthuwe", 331, 134), img("a5-weak-oowe", 277, 121)],
          note: "රතු රවුම: කොම්බුව ඉතා කුඩා, පිරුණු තිතක් මෙන් ලියා ඇත; “වේ” හි දිගු බව පෙන්වන ලකුණ පැහැදිලි නැත.",
        },
      },
    ],
  },
  a6: {
    terms: [
      { term: "පරතර රිද්මය", meaning: "මෙම ලියන්නා සාමාන්‍යයෙන් තබන ඉඩ ප්‍රමාණය. එය පැහැදිලිවම බිඳෙන තැන් පමණක් සලකන්න." },
    ],
    examples: [],
  },
  a6a: {
    terms: [{ term: "එක් ඒකකයක්", meaning: "ව්‍යංජනාක්ෂරය සහ එහි ලකුණු (උදා: කොම්බුව) එකම අකුරක් ලෙස සලකන්න; ඒවා අතර ඉඩ මෙහි නොසලකන්න." }],
    examples: [
      {
        title: "සමරති",
        stronger: { shots: [img("a6a-good-samarathi", 609, 171)], note: "අකුරු අතර පරතර ඒකාකාරීයි." },
        weaker: { shots: [img("a6a-weak-samarathi", 638, 179)], note: "අකුරු අතර පරතර අසමානයි." },
      },
      {
        title: "සබඳතා",
        stronger: { shots: [img("a6a-good-sabandatha", 656, 176)], note: "වචනය එක් ඒකකයක් ලෙස පෙනේ." },
        weaker: { shots: [img("a6a-weak-sabandatha", 574, 177)], note: "පළල පරතරයක් නිසා වචනය කොටස් දෙකක් මෙන් පෙනේ." },
      },
    ],
  },
  a6b: {
    terms: [],
    examples: [
      {
        title: "එක් පේළියක් බැගින්",
        stronger: { shots: [img("a6b-good", 1400, 68)], note: "වචන අතර පරතර ඒකාකාරීයි." },
        weaker: { shots: [img("a6b-weak", 1400, 116)], note: "සමහර වචන අතර පරතරය අනෙක් ඒවාට වඩා බොහෝ පළල හෝ පටුයි." },
      },
    ],
  },
  a6c: {
    terms: [{ term: "පේළි යුගලය", meaning: "එකිනෙකට යාබද පේළි දෙකක් සහ ඒ දෙක අතර ඇති ඉඩ. පේළි 6ක ඡේදයක පේළි යුගල 5ක් ඇත." }],
    examples: [
      {
        title: "පේළි තුනක කොටසක්",
        stronger: { shots: [img("a6c-good", 1400, 229)], note: "පේළි පැහැදිලිව වෙන් වී ඇත." },
        weaker: { shots: [img("a6c-weak", 1400, 263)], note: "වලිග සහ වළලු ඊළඟ පේළිය ස්පර්ශ කරයි." },
      },
    ],
  },
  a7: {
    terms: [
      { term: "රේඛාව (stroke)", meaning: "පෑන කඩදාසියෙන් ඔසවන්නේ නැතිව, එක් වරකට ඇඳෙන කොටස." },
      { term: "ස්ථාවර බව", meaning: "රේඛාව වෙව්ලීමක් හෝ රැළි නැතිව, සුමටව සහ පාලනය වී ගමන් කිරීම." },
      {
        term: "නිමාව",
        meaning: "රේඛාව ආරම්භ වන සහ අවසන් වන ආකාරය: පිරිසිදු ආරම්භයක් සහ ස්ථිර නැවතුමක්; ක්‍රමයෙන් මැකී යාමක්, තීන්ත ගොඩ ගැසීමක් හෝ කැළඹුණු අගක් නැත.",
      },
    ],
    examples: [
      {
        title: "එකම වචන දෙක (ඌවේ, ගමක) ලියන්නන් දෙදෙනෙකුගෙන්",
        stronger: {
          shots: [img("a7-good-oowe", 344, 157), img("a7-good-gamaka", 344, 116)],
          note: "රේඛා සුමටයි; ආරම්භ සහ අවසාන පිරිසිදුයි.",
        },
        weaker: {
          shots: [img("a7-weak-oowe", 237, 116), img("a7-weak-gamaka", 269, 103)],
          note: "රේඛා රැළි ගැසී, නොසුමටයි; රතු රවුම: ග අකුරේ ආරම්භය අපිළිවෙළ සහ තීන්ත ගොඩ වී ඇත.",
        },
      },
    ],
  },
  a8a: {
    terms: [
      { term: "ඇලවීම (slant)", meaning: "අකුරු වමට හෝ දකුණට ඇල වී (නැඹුරු වී) ඇති ආකාරය." },
      { term: "ස්ථාවර ඇලවීම", meaning: "ඡේදය පුරාම එකම දිශාවට, එකම ප්‍රමාණයෙන් ඇල වීම. මෙය දෝෂයක් නොවේ; වෙනස් වීම පමණක් සලකන්න." },
    ],
    examples: [
      {
        title: "ඡේදයේ පළමු පේළි තුන",
        stronger: { shots: [img("a8a-good", 1400, 177)], note: "ඇලවීම මුළු ඡේදය පුරාම එක ලෙස පවතී (කෙළින් ලිවීම)." },
        weaker: { shots: [img("a8a-weak", 1400, 240)], note: "වචනයෙන් වචනයට ඇලවීම වෙනස් වේ." },
      },
      {
        title: "සටහන",
        plain: [{ shot: img("a8a-steady-slant", 1400, 147), note: "ස්ථිරව ඇල වූ ලිවීම දෝෂයක් නොවේ (මට්ටම 0: නැත)" }],
      },
    ],
  },
  a8b: {
    terms: [
      { term: "ශෛලිය (style)", meaning: "ලියන්නා එක් එක් අකුර ලියන ආකාරය." },
      { term: "සම්පූර්ණ ආකාර දෙකක්", meaning: "එකම අකුර, දෙකම නිවැරදි නමුත් වෙනස් ආකාර දෙකකින් ලිවීම (උදා: එක් තැනක සරල කළ ආකාරය, වෙනත් තැනක සම්පූර්ණ ආකාරය)." },
    ],
    examples: [],
    pending: "උදාහරණය තවම එකතු කර නැත.",
  },
};

export const siGuide = (key: string): CriterionGuide | null => SI_GUIDE[key] ?? null;
