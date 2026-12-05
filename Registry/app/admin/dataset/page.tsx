import { requireAdmin } from "@/lib/auth";
import { listDatasets, listSamples, listStudies } from "@/lib/data";
import { currentScript } from "@/lib/script";
import { datasetOf } from "@/lib/types";
import { DatasetList } from "./DatasetList";

export const dynamic = "force-dynamic";

export default async function DatasetPage() {
  const s = await requireAdmin();
  const script = await currentScript(s.user);
  const [datasets, samples, studies] = await Promise.all([listDatasets(script), listSamples({ script }), listStudies(script)]);
  const sampleCounts = new Map<string, number>();
  const surveyCounts = new Map<string, number>();
  for (const sample of samples) sampleCounts.set(datasetOf(sample), (sampleCounts.get(datasetOf(sample)) ?? 0) + 1);
  for (const study of studies) surveyCounts.set(datasetOf(study), (surveyCounts.get(datasetOf(study)) ?? 0) + 1);
  return <DatasetList script={script} datasets={datasets.map((dataset) => ({
    id: dataset.id,
    name: dataset.name,
    samples: sampleCounts.get(dataset.id) ?? 0,
    surveys: surveyCounts.get(dataset.id) ?? 0,
  }))} />;
}
