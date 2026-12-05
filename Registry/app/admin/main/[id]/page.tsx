import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getStudy, listDatasets } from "@/lib/data";
import { currentScript } from "@/lib/script";
import { datasetOf } from "@/lib/types";
import { loadStudyPage } from "../../_study/load";
import { SurveyDetail } from "../../_study/StudyPage";

export const dynamic = "force-dynamic";

export default async function SurveyPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireAdmin();
  const { id } = await params;
  const study = await getStudy(id);
  if (!study || study.type !== "rubric") notFound();
  // Switching Sinhala/Tamil goes back to that script's list.
  if (study.script !== (await currentScript(s.user))) redirect("/admin/main");
  const dataset = (await listDatasets(study.script)).find((item) => item.id === datasetOf(study));
  if (!dataset) notFound();
  return <SurveyDetail data={await loadStudyPage(study.script, dataset, "rubric", id)} />;
}
