import { DEFAULT_FILTERS, type Filters } from "@/components/admin/SampleBrowser";
import type { Script, StudyType } from "@/lib/types";

/** Wording and defaults for main-study pages. */
export const COPY: Record<
  StudyType,
  { title: string; noun: string; listNoun: string; description: string; sampleHint: string; filters: Filters; invite: string }
> = {
  rubric: {
    title: "Main study",
    noun: "main study",
    listNoun: "main-study surveys",
    description:
      "Phase C. Raters open your link, enter their details, then rate each sample's overall look, legibility and every rubric criterion, and box weak regions.",
    sampleHint: "Usually every approved main-phase scan.",
    filters: { ...DEFAULT_FILTERS, phase: "main", qc: "qc_ok" },
    invite: "Hello! Thank you for rating handwriting for the Akshara study (University of Moratuwa). Open this link, enter your name and start:",
  },
};

/** Accounts studies: the message an admin sends a rater with their login (in the study's language). */
export function loginMessage(script: Script, url: string, username: string, password: string): string {
  return script === "si"
    ? [
        "Akshara අත් අකුරු ඇගයීම (මොරටුව විශ්වවිද්‍යාලය)",
        `සබැඳිය: ${url}`,
        `පරිශීලක නාමය (username): ${username}`,
        `මුරපදය (password): ${password}`,
        "ඔබේ පිළිතුරු එකින් එක සුරැකේ. ඕනෑම වේලාවක නවතා, පසුව මෙම සබැඳියෙන් නැවත පිවිස නැවැත්වූ තැනින් ඉදිරියට යා හැක.",
      ].join("\n")
    : [
        "Akshara handwriting rating (University of Moratuwa)",
        `Link: ${url}`,
        `Username: ${username}`,
        `Password: ${password}`,
        "Every answer is saved as you go. Stop at any time, then open the link and sign in again to continue where you stopped.",
      ].join("\n");
}
