import { redirect } from "next/navigation";
import { requireRater } from "@/lib/auth";
import { getStudy, raterQueue } from "@/lib/data";
import { formSize } from "@/lib/public";
import { isAccountsStudy } from "@/lib/types";
import { TamilTour } from "./TamilTour";
import { Tour } from "./Tour";

/** Main study: before the first form, the rater takes a short tour or skips it. */
export default async function Intro({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const s = await requireRater();
  const id = (await searchParams).study;
  const study = id ? await getStudy(id) : null;
  if (!study) redirect("/rate");
  if (study.type !== "rubric") redirect(`/rate/next?study=${study.id}`);
  if (study.script === "ta") {
    // The rater's first form as the rating page counts it (forms of the study's size, or fewer paragraphs when the
    // study has fewer), so the intro and "பந்தி 1 / n" agree.
    const { items } = await raterQueue(s.uid, study.id);
    const first = Math.min(...items.map((x) => x.batch ?? 1));
    const formCount = items.filter((x) => (x.batch ?? 1) === first).length;
    return <TamilTour studyId={study.id} formCount={formCount || formSize(study)} allAtOnce={isAccountsStudy(study)} />;
  }
  return <Tour studyId={study.id} allAtOnce={isAccountsStudy(study)} />;
}
