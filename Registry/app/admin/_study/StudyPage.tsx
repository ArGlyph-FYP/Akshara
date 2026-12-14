"use client";

import { ChevronRight, ClipboardList, Copy, FolderOpen, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { BackLink } from "@/components/admin/BackLink";
import { useRouter } from "next/navigation";
import { useState, useTransition, type MouseEvent } from "react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DatasetOption } from "@/lib/dataset-types";
import { formatDate } from "@/lib/dates";
import { SCRIPT_LABEL, STUDY_PATH, surveyPath, type Script, type StudyType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { COPY } from "./copy";
import type { StudyPageData, SurveySummary } from "./load";
import { SetupView } from "./SetupView";
import { STATUS } from "./status";
import { StudyView } from "./StudyView";

/** List screen: every survey of one type for the script, with a button to make a new one. */
export function SurveyList(props: {
  script: Script;
  type: StudyType;
  surveys: SurveySummary[];
}) {
  const copy = COPY[props.type];
  const path = STUDY_PATH[props.type];
  const newButton = (
    <Button asChild>
      <Link href={`${path}/new`}>
        <Plus /> New survey
      </Link>
    </Button>
  );
  const list = props.surveys.length ? (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      {props.surveys.map((s) => (
        <SurveyRow key={s.id} survey={s} script={props.script} href={`${path}/${s.id}`} />
      ))}
    </div>
  ) : (
    <EmptyState icon={<ClipboardList className="size-5" />} title={`No ${copy.listNoun} yet`}>
      <p>Create one, choose the samples it uses, and you get a link to share with readers.</p>
      <div className="mt-4">{newButton}</div>
    </EmptyState>
  );

  return (
    <div>
      <PageHeader
        title={`${SCRIPT_LABEL[props.script]} ${copy.listNoun}`}
        description="Surveys across your datasets. Create a survey, choose its dataset and samples, then add raters or share its link."
      >
        {newButton}
      </PageHeader>
      {list}
    </div>
  );
}

/**
 * One survey in the list. The whole card is a single link into the survey:
 * it highlights on hover, darkens while pressed, and shows a spinner the moment
 * it is clicked. Deleting a survey is done from inside the survey, not here.
 */
function SurveyRow({ survey: s, script, href }: { survey: SurveySummary; script: Script; href: string }) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const pct = s.total ? Math.round((100 * s.done) / s.total) : 0;
  async function copyLink(e: MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${surveyPath(script, s.token!)}`);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Open the survey to copy its link.");
    }
  }
  return (
    <div
      // Start loading the survey page as soon as the pointer is on the card.
      onMouseEnter={() => router.prefetch(href)}
      aria-busy={opening}
      className={cn(
        "group relative flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors duration-150",
        "before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary before:opacity-0 before:transition-opacity",
        "hover:bg-primary/5 hover:before:opacity-100 active:bg-primary/10",
        opening && "pointer-events-none bg-primary/10 before:opacity-100",
      )}
    >
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex items-center gap-2">
          {/* The link covers the whole card; only the copy button sits above it. */}
          <Link
            href={href}
            onClick={(e) => {
              // Ctrl/Cmd/middle-click opens a new tab: no spinner for this tab.
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              setOpening(true);
            }}
            className="truncate font-medium transition-colors after:absolute after:inset-0 group-hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {s.title}
          </Link>
          <Badge variant={s.status === "open" ? "default" : "outline"}>{STATUS[s.status].label}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Dataset: {s.dataset.name}</p>
        <div className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
          {s.token ? surveyPath(script, s.token) : "No link"} · created {formatDate(s.createdAt)}
        </div>
      </div>
      <div className="flex items-center gap-5 text-sm">
        <Figure label="Samples" value={s.samples} />
        <Figure label="Readers" value={s.readers} />
        <div className="w-32">
          <div className="text-xs text-muted-foreground">Responses</div>
          <div className="flex items-center gap-2">
            <span className="tabular-nums">{s.done}</span>
            <Progress value={pct} className="flex-1" aria-label={`${pct}% done`} />
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={copyLink}
          disabled={!s.token || s.status !== "open"}
          className={cn("relative z-10", s.status !== "open" && "invisible")}
        >
          <Copy /> Copy link
        </Button>
        {opening ? (
          <Loader2 className="size-4 animate-spin text-primary" aria-label="Opening survey" />
        ) : (
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        )}
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="w-16">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="tabular-nums">{value}</div>
    </div>
  );
}

/** "New survey" screen. */
export function NewSurvey({ script, datasets, data }: { script: Script; datasets: DatasetOption[]; data: StudyPageData | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const copy = COPY.rubric;
  return (
    <div>
      <BackLink href={STUDY_PATH.rubric} className="mb-1.5">
        All {copy.listNoun}
      </BackLink>
      <PageHeader
        title={`New ${SCRIPT_LABEL[script]} ${copy.noun} survey`}
        description="Choose a dataset, use all its available samples or pick individual ones, then create your survey."
      />
      <section className="mb-4 max-w-5xl rounded-xl border bg-card p-4">
        <div className="mb-3 flex items-center gap-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">1</span>
          <Label htmlFor="survey-dataset" className="font-medium">Dataset</Label>
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading dataset" />}
        </div>
        <Select value={data?.dataset.id ?? ""} disabled={pending} onValueChange={(id) => start(() => router.replace(`/admin/main/new?dataset=${encodeURIComponent(id)}`, { scroll: false }))}>
          <SelectTrigger id="survey-dataset" className="w-full sm:max-w-md"><SelectValue placeholder="Choose a dataset" /></SelectTrigger>
          <SelectContent>{datasets.map((dataset) => <SelectItem key={dataset.id} value={dataset.id}>{dataset.name}</SelectItem>)}</SelectContent>
        </Select>
        <p className="mt-2 text-sm text-muted-foreground">Only samples inside this dataset will be used.</p>
      </section>
      {data ? (
        <fieldset disabled={pending} aria-busy={pending} className={cn("min-w-0", pending && "pointer-events-none opacity-50")}>
          <SetupView data={data} />
        </fieldset>
      ) : (
        <EmptyState icon={<FolderOpen className="size-5" />} title="Choose a dataset to see its samples">
          Manage or create datasets on the <Link href="/admin/dataset" className="font-medium text-primary hover:underline">Datasets page</Link>.
        </EmptyState>
      )}
    </div>
  );
}

/** One survey: its link, readers, samples and responses. */
export function SurveyDetail({ data }: { data: StudyPageData }) {
  return <StudyView key={data.study!.id} data={data} study={data.study!} />;
}
