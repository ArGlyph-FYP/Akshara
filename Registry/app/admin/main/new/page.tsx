import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { listDatasets } from "@/lib/data";
import { currentScript } from "@/lib/script";
import { loadStudyPage } from "../../_study/load";
import { NewSurvey } from "../../_study/StudyPage";

export const dynamic = "force-dynamic";

export default async function NewSurveyPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const s = await requireAdmin();
  const script = await currentScript(s.user);
  const [query, datasets] = await Promise.all([searchParams, listDatasets(script)]);
  const dataset = datasets.find((item) => item.id === query.dataset);
  if (query.dataset && !dataset) redirect("/admin/main/new");
  const data = dataset ? await loadStudyPage(script, dataset, "rubric") : null;
  return <NewSurvey script={script} datasets={datasets.map((item) => ({ id: item.id, name: item.name }))} data={data} />;
}
