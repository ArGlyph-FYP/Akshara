import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { requireRater } from "@/lib/auth";
import { col, criteriaFor, getSamplesByIds, getStudy } from "@/lib/data";
import { itemContext, ratedCount } from "@/lib/queue";
import type { Assignment } from "@/lib/types";
import { MainRatingForm } from "./MainRatingForm";
import { RatingForm } from "./RatingForm";

export default async function RateItem({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  const [s, snap] = await Promise.all([requireRater(), col.assignments().doc(assignmentId).get()]);
  const a = snap.exists ? ({ id: snap.id, ...snap.data() } as Assignment) : null;
  if (!a || a.raterId !== s.uid) redirect("/rate");
  if (a.status !== "pending") redirect(`/rate/next?study=${a.studyId}`);
  const study = await getStudy(a.studyId);
  if (!study || !study.open) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-lg font-semibold">This study is closed</h1>
        <p className="mt-2 text-sm text-muted-foreground">Thank you for your help. The research team has stopped collecting responses.</p>
        <Button variant="outline" className="mt-4" asChild>
          <Link href="/rate">Back</Link>
        </Button>
      </main>
    );
  }
  // Place in the current 10-sample form (accounts studies: across everything the rater was given), the item
  // before it, and the item after it, so the form can load that one in the background and go straight there.
  // Without one, /rate/next decides (thank-you screen or the study list).
  const [{ position, total, prev, after }, [sample]] = await Promise.all([itemContext(a, study), getSamplesByIds([a.sampleId])]);
  const common = {
    assignmentId: a.id,
    studyId: study.id,
    // Only the opaque sample ID reaches the browser. Participant codes and repeat status are never sent.
    imageSrc: `/api/image/${a.sampleId}`,
    // Place in the queue (not the done count), so a page loaded ahead of time shows the right number.
    position,
    total,
    next: after
      ? { href: `/rate/${after.id}`, imageSrc: `/api/image/${after.sampleId}` }
      : { href: `/rate/next?study=${study.id}`, imageSrc: null },
  };

  const criteria = criteriaFor(study.script);

  if (study.script === "si" || study.script === "ta") {
    // The block (text 1 / text 2) comes from the paragraph number. The sample before is read only on a text 2
    // item, to tell whether this is where text 2 starts.
    const block = sample?.part === 2 ? 2 : 1;
    const prevSample = block === 2 && prev ? (await getSamplesByIds([prev.sampleId]))[0] : null;
    const blockChanged = block === 2 && !!prev && prevSample?.part !== 2;
    return (
      <MainRatingForm
        key={a.id}
        {...common}
        script={study.script}
        block={block}
        blockChanged={blockChanged}
        // Everything this rater has finished in the study, for the break prompt every few paragraphs.
        rated={await ratedCount(s.uid, study.id)}
        // A required break still running (or just ended), from the rater's own record: no extra read.
        breakUntil={s.user.breakUntil ?? null}
        // Raters who took the intro tour have just read the instructions: don't open them again.
        openHelp={position === 1 && s.user.training !== "done"}
        title={study.title}
        instructions={study.instructions}
        overallScale={study.overallScale}
        legibilityScale={study.legibilityScale ?? { min: 1, max: 10 }}
        criteria={criteria.map((c) => ({
          id: c.id,
          key: c.key,
          labelEn: c.labelEn,
          labelLocal: c.labelLocal,
          description: c.description,
          min: c.scaleMin,
          max: c.scaleMax,
        }))}
      />
    );
  }

  return (
    <RatingForm
      key={a.id}
      {...common}
      title={study.title}
      instructions={study.instructions}
      overallScale={study.overallScale}
      legibilityScale={study.legibilityScale ?? { min: 1, max: 5 }}
      criteria={criteria.map((c) => ({
        id: c.id,
        labelEn: c.labelEn,
        labelLocal: c.labelLocal,
        description: c.description,
        level: c.level,
        min: c.scaleMin,
        max: c.scaleMax,
      }))}
    />
  );
}
