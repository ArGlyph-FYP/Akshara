import { redirect } from "next/navigation";
import { requireRater } from "@/lib/auth";
import { getStudy } from "@/lib/data";
import { isAccountsStudy } from "@/lib/types";
import { TamilTour } from "./TamilTour";
import { Tour } from "./Tour";

/** Main study: before the first form, the rater takes a short tour or skips it. */
export default async function Intro({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireRater();
  const id = (await searchParams).study;
  const study = id ? await getStudy(id) : null;
  if (!study) redirect("/rate");
  if (study.type !== "rubric") redirect(`/rate/next?study=${study.id}`);
  if (study.script === "ta") return <TamilTour studyId={study.id} allAtOnce={isAccountsStudy(study)} />;
  return <Tour studyId={study.id} allAtOnce={isAccountsStudy(study)} />;
}
