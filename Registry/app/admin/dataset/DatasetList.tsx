import { ChevronRight, FolderOpen } from "lucide-react";
import Link from "next/link";
import { DatasetDialog } from "@/components/admin/DatasetDialog";
import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import type { DatasetSummary } from "@/lib/dataset-types";
import { SCRIPT_LABEL, type Script } from "@/lib/types";

export function DatasetList({ script, datasets }: { script: Script; datasets: DatasetSummary[] }) {
  return (
    <div>
      <PageHeader title={`${SCRIPT_LABEL[script]} datasets`} description="Open a dataset to browse, upload and manage its scans, or create a new dataset.">
        <DatasetDialog script={script} />
      </PageHeader>
      {datasets.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {datasets.map((dataset) => (
            <Link key={dataset.id} href={`/admin/dataset/${encodeURIComponent(dataset.id)}`} className="group flex items-start gap-4 rounded-xl border bg-card p-5 transition hover:border-primary/40 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="rounded-lg bg-brand-soft p-3 text-primary"><FolderOpen className="size-6" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-semibold">{dataset.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {dataset.samples} scan{dataset.samples === 1 ? "" : "s"} · {dataset.surveys} survey{dataset.surveys === 1 ? "" : "s"}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">Open dataset <ChevronRight className="size-4" /></span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon={<FolderOpen className="size-5" />} title="No datasets yet">Create a dataset to start uploading scans.</EmptyState>
      )}
    </div>
  );
}
