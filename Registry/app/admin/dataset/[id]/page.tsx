import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { listDatasets, listParticipants } from "@/lib/data";
import { datasetRows } from "@/lib/dataset";
import { currentScript } from "@/lib/script";
import { DatasetView } from "../DatasetView";

export const dynamic = "force-dynamic";

export default async function DatasetPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  const [{ id }, script] = await Promise.all([params, currentScript(session.user)]);
  const datasets = await listDatasets(script);
  const dataset = datasets.find((item) => item.id === id);
  if (!dataset) redirect("/admin/dataset");
  const [{ rows, studies }, participants] = await Promise.all([datasetRows(script, dataset.id), listParticipants()]);
  const scanCount: Record<string, number> = {};
  for (const row of rows) scanCount[row.code] = (scanCount[row.code] ?? 0) + 1;
  const known = Object.fromEntries(participants.map((participant) => [participant.code, { consent: !!participant.consentReceivedAt, withdrawn: participant.status === "withdrawn" }]));
  return <DatasetView script={script} dataset={{ id: dataset.id, name: dataset.name }} rows={rows} studies={studies} writers={participants.filter((participant) => participant.script === script)} scanCount={scanCount} known={known} />;
}
