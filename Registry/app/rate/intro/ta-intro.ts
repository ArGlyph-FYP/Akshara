/**
 * Wording of the Tamil intro tour that is not already in the rubric (the rest comes from lib/rubric/ta.ts and the
 * form's help text, which were reviewed). Tamil first, then English; both still need the Tamil reviewer's check.
 */
export interface TaIntroText {
  chooseTitle: string;
  chooseBody: string;
  take: string;
  skip: string;
  skipShort: string;
  back: string;
  next: string;
  start: string;
  scoresTitle: string;
  tryIt: string;
  criteriaTitle: string;
  levels: string;
  counts: string;
  lineGaps: string;
  page: string[];
  allAtOnce: string;
  /** The rater's own form size (the study's setting, or fewer when the study has fewer paragraphs). */
  forms: (n: number) => string;
  breaks: (every: number) => string;
}

export const TA_INTRO: TaIntroText = {
  chooseTitle: "மதிப்பிடத் தொடங்கும் முன்",
  chooseBody: "மதிப்பிடும் முறை பற்றிய சுருக்கமான அறிமுகத்தைப் (சுமார் 2 நிமிடம்) பார்க்கலாம். இந்தப் பணிக்குப் புதியவர் என்றால், இதைப் பார்க்கும்படி பரிந்துரைக்கிறோம்.",
  take: "சுருக்கமான அறிமுகம் (2 நிமிடம்)",
  skip: "அறிமுகத்தைத் தவிர்த்து மதிப்பிடத் தொடங்கு",
  skipShort: "அறிமுகத்தைத் தவிர்",
  back: "பின்செல்",
  next: "அடுத்து",
  start: "மதிப்பிடத் தொடங்கு",
  scoresTitle: "ஒட்டுமொத்த அழகும் வாசிப்புத் தெளிவும்: 1–10",
  tryIt: "முயற்சி செய்து பாருங்கள்: ஒரு எண்ணைத் தட்டுங்கள்",
  criteriaTitle: "மூன்று பிரிவுகள், பத்து அளவுகோல்கள்",
  levels: "பெரும்பாலான அளவுகோல்களுக்கு, பந்திக்கு மிகப் பொருந்தும் விளக்கமுள்ள நிலையைத் தேர்ந்தெடுங்கள்:",
  counts: "இடைவெளி பற்றிய இரண்டு அளவுகோல்களுக்கு, தெளிவாகத் தெரியும் குறையுள்ள இடங்களை எண்ணி ஒரு நிலையைத் தேர்ந்தெடுங்கள்:",
  lineGaps: "வரி இடைவெளிக்கு, வரிகளின் எண்ணிக்கையை அமைத்து, குறையுள்ள ஒவ்வொரு இடைவெளியையும் தட்டுங்கள்; நிலையைப் படிவமே கணக்கிடும்.",
  page: [
    "இடப்புறம் கையெழுத்துப் படம், வலப்புறம் கேள்விகள். படத்தை + / − மூலம் பெரிதாக்கி, இழுத்து நகர்த்தலாம்.",
    "குறைபாடுள்ள பகுதிகளைப் பெட்டியிட்டுக் குறிப்பது கட்டாயமில்லை.",
    "“அடுத்து” அழுத்தியதும் அந்தப் பந்தியின் பதில்கள் சேமிக்கப்படும். அதன் பின் அவற்றை மாற்ற முடியாது.",
  ],
  allAtOnce:
    "இந்த ஆய்வின் எல்லாப் பந்திகளும் உங்களுக்கு வழங்கப்பட்டுள்ளன. எப்போது வேண்டுமானாலும் நிறுத்திவிட்டு, மீண்டும் உள்நுழைந்து நிறுத்திய இடத்திலிருந்து தொடரலாம்.",
  forms: (n) => `ஒரு படிவத்தில் ${n} பந்திகள் உள்ளன. முடிவில், விரும்பினால் மேலும் பந்திகளை மதிப்பிடலாம்.`,
  breaks: (every) => `ஒவ்வொரு ${every} பந்திகளுக்குப் பிறகும் சிறிது ஓய்வு எடுங்கள். களைப்படைந்த கண்கள் மதிப்பீட்டை மாற்றிவிடும்.`,
};

export const TA_INTRO_EN: TaIntroText = {
  chooseTitle: "Before you start rating",
  chooseBody: "You can take a short intro to how the rating works (about 2 minutes). If you are new to this work, we recommend it.",
  take: "Short intro (2 minutes)",
  skip: "Skip the intro and start rating",
  skipShort: "Skip the intro",
  back: "Back",
  next: "Next",
  start: "Start rating",
  scoresTitle: "Overall aesthetics and legibility: 1–10",
  tryIt: "Try it: tap a number",
  criteriaTitle: "Three groups, ten criteria",
  levels: "For most criteria, choose the level whose description fits the paragraph best:",
  counts: "For the two spacing criteria, count the places with a clearly visible problem and choose a level:",
  lineGaps: "For line spacing, set the number of lines and tap each gap with a problem; the form works out the level.",
  page: [
    "The handwriting is on the left and the questions on the right. Zoom the scan with + / − and drag to move it.",
    "Marking weak areas with boxes is optional.",
    "Your answers on a paragraph are saved when you press “Next”. After that they can't be changed.",
  ],
  allAtOnce:
    "You have every paragraph in this study. You can stop at any time, sign in again later and carry on where you stopped.",
  forms: (n) => `A form has ${n} paragraphs. At the end you can rate more if you like.`,
  breaks: (every) => `Take a short break after every ${every} paragraphs. Tired eyes change how you rate.`,
};
