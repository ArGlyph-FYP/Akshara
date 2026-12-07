"use client";

import { ArrowLeft, ArrowRight, GraduationCap, Languages, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ScoreButtons } from "@/components/ScoreButtons";
import { Button } from "@/components/ui/button";
import { formRubric, formRubricEnglish } from "@/lib/rubric/form";
import { BAND_RANGES, bandIndex } from "@/lib/rubric/si";
import { COUNT_NAMES, COUNT_NAMES_EN, GROUPS, LEVEL_NAMES, LEVEL_NAMES_EN } from "@/lib/rubric/ta";
import { cn } from "@/lib/utils";
import { BREAK_EVERY, HelpGroups } from "../[assignmentId]/MainRatingForm";
import { recordTraining } from "../actions";
import { TA_INTRO, TA_INTRO_EN } from "./ta-intro";

/**
 * A short Tamil intro to the main-study form (4 cards), which raters can skip. Most of the text is the rubric's own
 * (instructions, bands, groups, levels), so the intro and the form say the same thing in the same words.
 */
export function TamilTour({
  studyId,
  formCount,
  allAtOnce = false,
}: {
  studyId: string;
  /** Paragraphs in the rater's first form, as the form will count them ("பந்தி 1 / n"). */
  formCount: number;
  /** Accounts study: the rater has every sample. */
  allAtOnce?: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null); // null = the choice screen
  const [busy, setBusy] = useState(false);
  const [tryScore, setTryScore] = useState<number | null>(null);
  // Same language setting as the rating form, so a rater who prefers English keeps it.
  const [english, setEnglish] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("akshara.formLang") === "en") setEnglish(true);
    } catch {}
  }, []);
  const switchLang = () => {
    setEnglish(!english);
    try {
      localStorage.setItem("akshara.formLang", english ? "local" : "en");
    } catch {}
  };
  const R = english ? formRubricEnglish("ta")! : formRubric("ta");
  const t = english ? TA_INTRO_EN : TA_INTRO;

  async function finish(choice: "done" | "skipped") {
    setBusy(true);
    await recordTraining(choice);
    router.push(`/rate/next?study=${studyId}`);
  }

  const langButton = (
    <Button variant="outline" size="sm" className="h-7 shrink-0 text-xs" onClick={switchLang}>
      <Languages /> {R.ui.switchLang}
    </Button>
  );

  if (step === null) {
    return (
      <main className="mx-auto max-w-md space-y-6 px-4 py-12">
        <div className="flex justify-end">{langButton}</div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t.chooseTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.chooseBody}</p>
        </div>
        <Button className="h-12 w-full text-base" onClick={() => setStep(0)} disabled={busy}>
          <GraduationCap /> {t.take}
        </Button>
        <Button variant="outline" className="h-12 w-full text-base" onClick={() => finish("skipped")} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {t.skip}
        </Button>
      </main>
    );
  }

  const groupLabel = (g: (typeof GROUPS)[number]) => (english ? g.labelEn : g.label);
  const groupQuestion = (g: (typeof GROUPS)[number]) => (english ? g.question : g.questionTa);
  const cards = [
    {
      // No heading: the card is a few short points about the page.
      title: null,
      body: (
        <div className="space-y-3">
          {/* The scores and the three groups have their own cards (3 and 4), so this card doesn't list them. */}
          {t.page.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>{allAtOnce ? t.allAtOnce : t.forms(formCount)}</p>
          <p className="rounded-lg bg-brand-soft p-3">{t.breaks(BREAK_EVERY)}</p>
        </div>
      ),
    },
    {
      title: R.ui.helpTitle,
      body: R.helpGroups ? <HelpGroups groups={R.helpGroups} onSwitchLang={null} /> : null,
    },
    {
      title: t.scoresTitle,
      body: (
        <div className="space-y-3">
          <p>{R.bandHowto}</p>
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 rounded-lg bg-muted/60 p-3">
            {BAND_RANGES.map((r, i) => (
              <div key={r} className="contents">
                <span className="font-medium tabular-nums">{r}</span>
                <span>{R.bandNames[i]}</span>
              </div>
            ))}
          </div>
          {R.choices?.withinBand && <p className="text-muted-foreground">{R.choices.withinBand}</p>}
          <div className="rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">
              {t.tryIt} · {R.overall.label}
            </p>
            <ScoreButtons compact scale={{ min: 1, max: 10 }} value={tryScore} onChange={setTryScore} lowLabel={R.overall.low} highLabel={R.overall.high} />
            <p className="mt-1 min-h-10 text-xs text-primary">
              {tryScore !== null && (
                <>
                  <b>{R.bandNames[bandIndex(tryScore)]}</b>: {R.overall.bands[bandIndex(tryScore)]}
                </>
              )}
            </p>
          </div>
        </div>
      ),
    },
    {
      title: t.criteriaTitle,
      body: (
        <div className="space-y-3">
          <p>{R.criteriaIntro}</p>
          <ol className="space-y-1.5">
            {GROUPS.map((g, i) => (
              <li key={g.key} className="rounded-lg border p-2.5">
                <p className="text-xs text-muted-foreground">{R.ui.partOf(i + 1, GROUPS.length)}</p>
                <p className="font-semibold">{groupLabel(g)}</p>
                <p className="text-muted-foreground">{groupQuestion(g)}</p>
              </li>
            ))}
          </ol>
          <p>{t.levels}</p>
          <p className="rounded-lg bg-muted/60 p-3">{/* Worst first, as on the form. */}
            {[...(english ? LEVEL_NAMES_EN : LEVEL_NAMES)].reverse().join(" · ")}</p>
          <p>{t.counts}</p>
          <p className="rounded-lg bg-muted/60 p-3">{[...(english ? COUNT_NAMES_EN : COUNT_NAMES)].reverse().join(" · ")}</p>
          <p className="text-muted-foreground">{t.lineGaps}</p>
        </div>
      ),
    },
  ];
  const last = step === cards.length - 1;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-lg flex-col px-4 py-8">
      <div className="mb-4 flex items-center gap-1.5">
        {cards.map((_, i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground tabular-nums">
          {step + 1} / {cards.length}
        </p>
        {langButton}
      </div>
      {cards[step].title && <h1 className="mt-1 text-xl font-semibold tracking-tight">{cards[step].title}</h1>}
      <div className="mt-4 flex-1 text-sm leading-relaxed">{cards[step].body}</div>
      <div className="mt-6 flex gap-2">
        <Button variant="outline" className="h-11" onClick={() => setStep(step === 0 ? null : step - 1)} disabled={busy}>
          <ArrowLeft /> {t.back}
        </Button>
        {last ? (
          <Button className="h-11 flex-1" onClick={() => finish("done")} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} {t.start}
          </Button>
        ) : (
          <Button className="h-11 flex-1" onClick={() => setStep(step + 1)}>
            {t.next} <ArrowRight />
          </Button>
        )}
      </div>
      {!last && (
        <button
          type="button"
          className="mt-3 text-center text-xs text-muted-foreground underline-offset-4 hover:underline"
          onClick={() => finish("skipped")}
          disabled={busy}
        >
          {t.skipShort}
        </button>
      )}
    </main>
  );
}
