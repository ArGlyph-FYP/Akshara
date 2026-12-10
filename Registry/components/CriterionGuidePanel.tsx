"use client";

import { useState, type ReactNode } from "react";
import { ZoomIn } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { RichText } from "@/lib/rubric/rich";
import type { CriterionGuide, GuideExample, GuideShot, GuideUi } from "@/lib/rubric/si-guide";
import type { Option } from "@/lib/rubric/si";
import { cn } from "@/lib/utils";

/**
 * Side panel opened from "බලන්න" next to a criterion: a few short "how to rate" lines and Stronger / Weaker example
 * crops (since the 7 Dec 2026 pilot: no word list and no long text; the options are on the form as cards). Without
 * how-to lines (Tamil) it shows the full "what to judge" text, the `extra` content and the option list. Non-modal on purpose, so the rater can keep zooming and panning the scan beside it
 * (on a wide screen the panel covers only the form column). It closes with ✕ or Esc, not by touching the scan.
 */
export function CriterionGuidePanel(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  code: string;
  showCode: boolean;
  label: string;
  /** Short English name shown after the label (A7 "Stroke quality"). */
  labelHint?: string;
  question: string;
  lookFor: string;
  notJudged?: string;
  /** Empty for a group heading (A6), which has no options of its own. */
  options: Option[];
  guide: CriterionGuide | null;
  ui: GuideUi;
  /** Shown after the look-for text (Tamil: the criterion's example pictures, which have their own layout). */
  extra?: ReactNode;
}) {
  const [zoom, setZoom] = useState<GuideShot | null>(null);
  const g = props.guide;
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange} modal={false}>
      <SheetContent
        side="right"
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-[460px]"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="flex items-baseline gap-1.5">
            {props.showCode && <span className="font-mono text-xs text-muted-foreground">{props.code}</span>}
            <span className="font-semibold">{props.label}</span>
            {props.labelHint && <span className="text-xs font-normal text-muted-foreground">({props.labelHint})</span>}
          </SheetTitle>
          <SheetDescription className="text-xs leading-relaxed">{props.question || props.ui.lookFor}</SheetDescription>
        </SheetHeader>

        <div className="space-y-5 p-4 text-xs leading-relaxed">
          {g?.howTo && g.howTo.length > 0 ? (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold">{props.ui.howTo}</h3>
              <ul className="list-disc space-y-1 rounded-lg border border-primary/20 bg-brand-soft p-2.5 pl-6 text-[13px]">
                {g.howTo.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold">{props.ui.lookFor}</h3>
              <p className="whitespace-pre-line"><RichText text={props.lookFor} /></p>
              {props.notJudged && <p className="mt-2 text-muted-foreground"><RichText text={props.notJudged} /></p>}
            </section>
          )}

          {props.extra}

          {g && (g.examples.length > 0 || g.pending) && (
            <section>
              <h3 className="mb-0.5 text-sm font-semibold">{props.ui.examples}</h3>
              {g.examples.length > 0 && (
                <p className="mb-2 inline-flex items-center gap-1 text-muted-foreground">
                  <ZoomIn className="size-3.5" aria-hidden /> {props.ui.zoom}
                </p>
              )}
              <div className="space-y-4">
                {g.examples.map((ex) => (
                  <Example key={ex.title} ex={ex} ui={props.ui} onZoom={setZoom} />
                ))}
              </div>
              {g.pending && <p className="rounded-lg border border-dashed p-2.5 text-muted-foreground">{g.pending}</p>}
            </section>
          )}

          {props.options.length > 0 && !g?.howTo?.length && (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold">{props.ui.options}</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-muted/60 p-2.5">
                {props.options.map((o) => (
                  <div key={o.value} className="contents">
                    <dt className="font-medium whitespace-nowrap">{o.name}</dt>
                    <dd>{o.description}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <button
            type="button"
            onClick={() => props.onOpenChange(false)}
            className="h-9 w-full rounded-md border bg-card text-sm font-medium hover:border-primary/50"
          >
            {props.ui.close}
          </button>
        </div>

        {zoom && (
          <button
            type="button"
            aria-label={props.ui.close}
            onClick={() => setZoom(null)}
            className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-black/80 p-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zoom.src} alt="" className="max-h-[90vh] max-w-[96vw] rounded bg-white object-contain p-2" />
          </button>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** The example crops of one criterion with their own tap-to-enlarge view (used by the full-rubric dialog). */
export function GuideExamples({ examples, ui }: { examples: GuideExample[]; ui: GuideUi }) {
  const [zoom, setZoom] = useState<GuideShot | null>(null);
  return (
    <>
      <div className="space-y-3">
        {examples.map((ex) => (
          <Example key={ex.title} ex={ex} ui={ui} onZoom={setZoom} />
        ))}
      </div>
      {zoom && (
        <button
          type="button"
          aria-label={ui.close}
          onClick={() => setZoom(null)}
          className="fixed inset-0 z-[60] flex cursor-zoom-in items-center justify-center bg-black/80 p-3"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom.src} alt="" className="max-h-[90vh] max-w-[96vw] rounded bg-white object-contain p-2" />
        </button>
      )}
    </>
  );
}

function Example({ ex, ui, onZoom }: { ex: GuideExample; ui: GuideUi; onZoom: (s: GuideShot) => void }) {
  return (
    <figure className="space-y-2 rounded-lg border p-2.5">
      <figcaption className="font-medium">{ex.title}</figcaption>
      {ex.plain?.map((p) => (
        <div key={p.shot.src}>
          <Shot shot={p.shot} onZoom={onZoom} />
          <p className="mt-0.5 text-muted-foreground">{p.note}</p>
        </div>
      ))}
      {ex.stronger && <Side kind="stronger" label={ui.stronger} shots={ex.stronger.shots} note={ex.stronger.note} onZoom={onZoom} />}
      {ex.weaker && <Side kind="weaker" label={ui.weaker} shots={ex.weaker.shots} note={ex.weaker.note} onZoom={onZoom} />}
    </figure>
  );
}

function Side(props: { kind: "stronger" | "weaker"; label: string; shots: GuideShot[]; note: string; onZoom: (s: GuideShot) => void }) {
  const good = props.kind === "stronger";
  return (
    <div className={cn("rounded-md border-l-4 pl-2", good ? "border-emerald-600" : "border-amber-600")}>
      <p className={cn("font-semibold", good ? "text-emerald-700" : "text-amber-700")}>
        {good ? "✓" : "✕"} {props.label}
      </p>
      <div className="mt-1 flex flex-wrap items-end gap-2">
        {props.shots.map((s) => (
          <Shot key={s.src} shot={s} onZoom={props.onZoom} />
        ))}
      </div>
      <p className="mt-1">{props.note}</p>
    </div>
  );
}

/** One example crop at its own size (never stretched past it), shrunk to fit the panel; tap to see it larger. */
function Shot({ shot, onZoom }: { shot: GuideShot; onZoom: (s: GuideShot) => void }) {
  return (
    <button type="button" onClick={() => onZoom(shot)} className="block w-fit max-w-full cursor-zoom-in rounded border bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shot.src} width={shot.w} height={shot.h} loading="lazy" alt="" className="h-auto max-w-full" style={{ width: shot.w }} />
    </button>
  );
}
