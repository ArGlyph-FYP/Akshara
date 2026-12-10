import { CRITERIA as TA_CRITERIA } from "@/lib/rubric/ta";
import type { Script } from "@/lib/types";

/**
 * Reader-facing text for the public survey pages and the main-study form.
 * Sinhala is a draft for proofreading. Tamil (Dec 2026) is a first draft written for the app, using the form's
 * reviewed words (ஒட்டுமொத்த அழகு, வாசிப்புத் தெளிவு, பந்தி); it needs the Tamil reviewer's check, the consent text
 * above all. The English describes the Tamil main study (rubric v0.5.1.5) and is kept as the reference for it.
 */
export interface SurveyText {
  greeting: string;
  intro: (count: number, minutes: number) => string;
  name: string;
  age: string;
  ageError: string;
  occupation: string;
  occupationHint: string;
  contact: string;
  contactHint: string;
  firstLanguage: string;
  yes: string;
  no: string;
  adult: string;
  consent: string;
  start: string;
  resumeNote: string;
  /** Shown while the page checks whether this browser already started the survey. */
  resuming: string;
  closedTitle: string;
  closedBody: string;
  allFull: string;
  required: string;
  // Form and end-of-form screens
  doneTitle: string;
  doneBody: (n: number) => string;
  rateMore: (n: number) => string;
  /** End of a form when the reader can't be given another one (they have rated every sample, or the rest are full). */
  noneLeft: string;
  breakNote: string;
  continueForm: string;
  // Accounts studies: sign-in with the username and password from the research team
  loginIntro: (count: number) => string;
  username: string;
  password: string;
  show: string;
  hide: string;
  signIn: string;
  loginNote: string;
  loginFailed: string;
  notAssigned: string;
  allDone: string;
}

const si: SurveyText = {
  greeting: "ආයුබෝවන්!",
  intro: (count, minutes) =>
    `මොරටුව විශ්වවිද්‍යාලයේ Akshara පර්යේෂණය සඳහා සිංහල අත් අකුරු ඇගයීම. ඔබට අත් අකුරු ඡේද ${count}ක් එකින් එක පෙන්වනු ඇත. සෑම ඡේදයකටම එහි සමස්ත අලංකාරය, කියවීමේ පහසුව සහ නිර්ණායක අටක් සඳහා 1–10 ලකුණු දෙන්න; කැමති නම් දුර්වල තැන් සලකුණු කරන්න. මිනිත්තු ${minutes}ක් පමණ ගත වේ.`,
  name: "ඔබේ නම",
  age: "වයස",
  ageError: "වයස 18 සිට 100 දක්වා අංකයක් ලෙස ඇතුළත් කරන්න.",
  occupation: "රැකියාව / අධ්‍යාපනය",
  occupationHint: "උදා: ගුරු, ඉංජිනේරු, උපාධි අපේක්ෂක, උසස් පෙළ",
  contact: "දුරකථන අංකය හෝ ඊමේල්",
  contactHint: "පර්යේෂණය සම්බන්ධයෙන් ඔබව සම්බන්ධ කර ගැනීමට පමණි",
  firstLanguage: "සිංහල ඔබේ මව් භාෂාවද?",
  yes: "ඔව්",
  no: "නැත",
  adult: "මගේ වයස අවුරුදු 18 හෝ ඊට වැඩිය.",
  consent:
    "මම මෙම පර්යේෂණයට සහභාගී වීමට එකඟ වෙමි. මගේ පිළිතුරු පර්යේෂණ ප්‍රකාශනවල සහ නම් රහිත පර්යේෂණ දත්ත කට්ටලයක භාවිත කළ හැක; මගේ නම සහ සම්බන්ධතා විස්තර කිසිවිටෙක ප්‍රසිද්ධ නොකෙරේ.",
  start: "ආරම්භ කරන්න",
  resumeNote: "ඔබේ ප්‍රගතිය මෙම උපාංගයේ සුරැකේ. පිටුව වසා පසුව මෙම සබැඳියෙන්ම නැවත පැමිණිය හැක.",
  resuming: "ඔබ නැවැත්වූ තැන සොයමින්…",
  closedTitle: "මෙම සමීක්ෂණය වසා ඇත",
  closedBody: "Akshara පර්යේෂණය කෙරෙහි ඔබ දැක්වූ උනන්දුවට ස්තූතියි.",
  allFull: "සියලු ඡේදවලට අවශ්‍ය ඇගයීම් ලැබී ඇත. ඔබගේ සහාය ගැන ස්තූතියි!",
  required: "කරුණාකර සියලු තොරතුරු පුරවන්න.",
  doneTitle: "ස්තූතියි!",
  doneBody: (n) => `ඔබ ඡේද ${n}ක් ඇගයුවා. ඔබේ පිළිතුරු සුරැකිණි.`,
  rateMore: (n) => `තවත් ඡේද ${n}ක් ඇගයීමට`,
  noneLeft: "දැනට ඔබට ඇගයීමට තවත් ඡේද නැත. ඔබගේ සහාය ගැන බොහොම ස්තූතියි!",
  breakNote: "ඔබ මේ වන විට ඡේද 30කට වඩා ඇගයුවා. නැවුම් ඇසකින් බැලීමට, තවත් ඇගයීමට පෙර විවේකයක් ගන්න.",
  continueForm: "නැවත ආරම්භ කරන්න",
  loginIntro: (count) =>
    `මොරටුව විශ්වවිද්‍යාලයේ Akshara පර්යේෂණය සඳහා සිංහල අත් අකුරු ඇගයීම. ඔබට ඇගයීමට ඡේද ${count}ක් ඇත. පර්යේෂණ කණ්ඩායම ඔබට ලබා දුන් පරිශීලක නාමය සහ මුරපදය ඇතුළත් කර පිවිසෙන්න.`,
  username: "පරිශීලක නාමය (username)",
  password: "මුරපදය (password)",
  show: "පෙන්වන්න",
  hide: "සඟවන්න",
  signIn: "පිවිසෙන්න",
  loginNote: "සෑම ඡේදයකම පිළිතුරු එකවරම සුරැකේ. ඔබට පහසු වේගයෙන් ඇගයිය හැක: ඕනෑම වේලාවක පිටුව වසා, පසුව මෙම සබැඳියෙන් නැවත පිවිස නැවැත්වූ තැනින් ඉදිරියට යන්න (වෙනත් උපාංගයකින් වුවද).",
  loginFailed: "පරිශීලක නාමය හෝ මුරපදය වැරදියි. නැවත පරීක්ෂා කරන්න.",
  notAssigned: "මෙම ගිණුමට මෙම සමීක්ෂණය පවරා නැත. පර්යේෂණ කණ්ඩායම අමතන්න.",
  allDone: "ඔබට පවරා ඇති සියලු ඡේද ඇගයීම අවසන්. ඔබගේ සහාය ගැන බොහොම ස්තූතියි!",
};

const ta: SurveyText = {
  greeting: "வணக்கம்!",
  intro: (count, minutes) =>
    `மொறட்டுவ பல்கலைக்கழகத்தின் Akshara ஆய்வுக்கான தமிழ்க் கையெழுத்து மதிப்பீடு. கையெழுத்துப் பந்திகள் ${count} ஒவ்வொன்றாகக் காட்டப்படும். ஒவ்வொரு பந்திக்கும் ஒட்டுமொத்த அழகு, வாசிப்புத் தெளிவு ஆகிய இரண்டுக்கும் 1–10 மதிப்பெண் வழங்குங்கள்; பின்னர் எழுத்துகள், இடைவெளிகள், முழுப் பந்தி பற்றிய ${TA_CRITERIA.length} சிறு கேள்விகளுக்குப் பொருத்தமான விளக்கத்தைத் தேர்ந்தெடுங்கள். விரும்பினால் குறைபாடுள்ள பகுதிகளைப் பெட்டியிட்டுக் குறிக்கலாம். இதற்குச் சுமார் ${minutes} நிமிடங்கள் ஆகும்.`,
  name: "உங்கள் பெயர்",
  age: "வயது",
  ageError: "உங்கள் வயதை 18 முதல் 100 வரையான எண்ணாக உள்ளிடுங்கள்.",
  occupation: "தொழில் / கல்வி",
  occupationHint: "உ-ம்: ஆசிரியர், பொறியியலாளர், பல்கலைக்கழக மாணவர், க.பொ.த உயர்தரம்",
  contact: "தொலைபேசி இலக்கம் அல்லது மின்னஞ்சல்",
  contactHint: "இந்த ஆய்வு தொடர்பாக உங்களைத் தொடர்புகொள்ள மட்டும்",
  firstLanguage: "தமிழ் உங்கள் தாய்மொழியா?",
  yes: "ஆம்",
  no: "இல்லை",
  adult: "எனக்கு 18 வயது அல்லது அதற்கு மேல்.",
  consent:
    "இந்த ஆய்வில் பங்கேற்க நான் சம்மதிக்கிறேன். எனது பதில்கள் ஆய்வு வெளியீடுகளிலும், பெயர் நீக்கப்பட்ட ஆய்வுத் தரவுத்தொகுப்பிலும் பயன்படுத்தப்படலாம்; எனது பெயரும் தொடர்பு விவரங்களும் ஒருபோதும் வெளியிடப்படமாட்டா.",
  start: "தொடங்குங்கள்",
  resumeNote: "உங்கள் முன்னேற்றம் இந்தச் சாதனத்தில் சேமிக்கப்படும். பக்கத்தை மூடிவிட்டு, பின்னர் இதே இணைப்பின் மூலம் மீண்டும் வரலாம்.",
  resuming: "நீங்கள் நிறுத்திய இடத்தைத் தேடுகிறது…",
  closedTitle: "இந்தக் கருத்தாய்வு மூடப்பட்டுள்ளது",
  closedBody: "Akshara ஆய்வில் நீங்கள் காட்டிய ஆர்வத்துக்கு நன்றி.",
  allFull: "எல்லாப் பந்திகளுக்கும் தேவையான மதிப்பீடுகள் கிடைத்துவிட்டன. உங்கள் உதவிக்கு நன்றி!",
  required: "தயவுசெய்து எல்லா விவரங்களையும் நிரப்புங்கள்.",
  doneTitle: "நன்றி!",
  doneBody: (n) => `நீங்கள் ${n} பந்திகளை மதிப்பிட்டுள்ளீர்கள். உங்கள் பதில்கள் சேமிக்கப்பட்டுள்ளன.`,
  rateMore: (n) => `இன்னும் ${n} பந்திகளை மதிப்பிடுங்கள்`,
  noneLeft: "இப்போது நீங்கள் மதிப்பிட வேறு பந்திகள் இல்லை. உங்கள் உதவிக்கு மிக்க நன்றி!",
  breakNote: "நீங்கள் இதுவரை 30-க்கும் மேற்பட்ட பந்திகளை மதிப்பிட்டுள்ளீர்கள். புதிய பார்வையுடன் மதிப்பிட, தொடர்வதற்கு முன் சிறிது ஓய்வு எடுங்கள்.",
  continueForm: "தொடருங்கள்",
  loginIntro: (count) =>
    `மொறட்டுவ பல்கலைக்கழகத்தின் Akshara ஆய்வுக்கான தமிழ்க் கையெழுத்து மதிப்பீடு. நீங்கள் மதிப்பிட ${count} பந்திகள் உள்ளன. ஆய்வுக் குழு வழங்கிய பயனர்பெயர், கடவுச்சொல் மூலம் உள்நுழையுங்கள்.`,
  username: "பயனர்பெயர் (username)",
  password: "கடவுச்சொல் (password)",
  show: "காட்டு",
  hide: "மறை",
  signIn: "உள்நுழையுங்கள்",
  loginNote:
    "ஒவ்வொரு பந்தியின் பதில்களும் அடுத்த பந்திக்குச் செல்லும்போதே சேமிக்கப்படும். உங்களுக்கு வசதியான வேகத்தில் மதிப்பிடலாம்: எப்போது வேண்டுமானாலும் பக்கத்தை மூடிவிட்டு, பின்னர் இதே இணைப்பின் மூலம் மீண்டும் உள்நுழைந்து, நிறுத்திய இடத்திலிருந்து தொடரலாம் (வேறு சாதனத்திலிருந்தும்).",
  loginFailed: "பயனர்பெயர் அல்லது கடவுச்சொல் சரியில்லை. இரண்டையும் சரிபார்த்து மீண்டும் முயலுங்கள்.",
  notAssigned: "இந்தக் கணக்கு இந்தக் கருத்தாய்வில் சேர்க்கப்படவில்லை. ஆய்வுக் குழுவைத் தொடர்புகொள்ளுங்கள்.",
  allDone: "உங்களுக்கு வழங்கப்பட்ட எல்லாப் பந்திகளையும் மதிப்பிட்டு முடித்துவிட்டீர்கள். உங்கள் உதவிக்கு மிக்க நன்றி!",
};

/** The Tamil survey in English: the reference for the Tamil text, and for any script without its own text. */
const en: SurveyText = {
  greeting: "Hello!",
  intro: (count, minutes) =>
    `You'll rate ${count} handwriting samples, one at a time. For each, give two scores from 1 to 10 (how good it looks overall and how easy it is to read), then answer ${TA_CRITERIA.length} short questions about the letters, the spacing and the paragraph as a whole by picking the description that fits. You can also box the weak parts. It takes about ${minutes} minutes.`,
  name: "Your name",
  age: "Age",
  ageError: "Enter your age as a number from 18 to 100.",
  occupation: "Occupation / education",
  occupationHint: "e.g. teacher, engineer, undergraduate, A/L",
  contact: "Phone or email",
  contactHint: "only to contact you about the study",
  firstLanguage: "Is this script's language your first language?",
  yes: "Yes",
  no: "No",
  adult: "I am 18 years old or older.",
  consent:
    "I agree to take part. My answers may be used in research publications and in an anonymised research dataset; my name and contact details are never published.",
  start: "Start",
  resumeNote: "Your progress is saved on this device, so you can close the page and come back to this link later.",
  resuming: "Finding where you stopped…",
  closedTitle: "This survey is closed",
  closedBody: "Thank you for your interest in the Akshara study.",
  allFull: "Every sample already has enough ratings. Thank you for your help!",
  required: "Please fill in every field.",
  doneTitle: "Thank you!",
  doneBody: (n) => `You rated ${n} samples. Your answers are saved.`,
  rateMore: (n) => `Rate ${n} more`,
  noneLeft: "There are no more samples for you to rate right now. Thank you for your help!",
  breakNote: "You have rated more than 30 samples. Take a break before rating more, so you see them with fresh eyes.",
  continueForm: "Continue",
  loginIntro: (count) =>
    `Handwriting rating for the Akshara study (University of Moratuwa). You have ${count} samples to rate. Sign in with the username and password the research team gave you.`,
  username: "Username",
  password: "Password",
  show: "Show",
  hide: "Hide",
  signIn: "Sign in",
  loginNote: "Each answer is saved as soon as you move on. Rate at your own pace: close the page at any time, then sign in again with this link to continue where you stopped (on any device).",
  loginFailed: "That username or password isn't right. Please check both and try again.",
  notAssigned: "This account hasn't been added to this survey. Please contact the research team.",
  allDone: "You have rated every sample assigned to you. Thank you for your help!",
};

export const surveyText = (script: Script): SurveyText => (script === "si" ? si : script === "ta" ? ta : en);
