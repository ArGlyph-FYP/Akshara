"use server";

import { run } from "@/lib/action";
import { assertStaff } from "@/lib/auth";
import { afterRating, breakRunning } from "@/lib/breaks";
import { newId } from "@/lib/codes";
import { col, criteriaFor, db, getStudy } from "@/lib/data";
import { assignNextBatch } from "@/lib/public";
import { rubricVersionFor } from "@/lib/rubric/criteria";
import { formRubric } from "@/lib/rubric/form";
import { isAccountsStudy, isSupportedStudy, type Assignment, type Rating, type Region, type Scale } from "@/lib/types";

export interface RatingInput {
  assignmentId: string;
  /** Null only with `unscorable`. */
  overall: number | null;
  /** Rubric studies. */
  legibility?: number | null;
  criterionScores?: Record<string, number>;
  regions?: Region[];
  /** Sinhala v12: criteria answered "not applicable", a copying error, or an image that can't be judged (with a reason). */
  notApplicable?: string[];
  copyError?: boolean;
  unscorable?: boolean;
  unscorableReason?: string;
  comment?: string;
  durationMs: number;
}

const inScale = (v: unknown, s: Scale) => Number.isInteger(v) && (v as number) >= s.min && (v as number) <= s.max;
const clamp = (v: number) => Math.min(1, Math.max(0, Number(v) || 0));
const clampBox = (g: Region) => ({ x: clamp(g.x), y: clamp(g.y), w: clamp(g.w), h: clamp(g.h) });

/**
 * Saves one main-study rating and marks the queue item done. `breakUntil` is set when the rater must now rest
 * (this rating completed a block of LONG_BREAK_EVERY), or when the rating was refused because a break is running.
 * `sinceBreak` is the rater's count since their last break, for the short prompt; `alreadyDone` means the item was
 * saved (or skipped) before, so the form can simply move on.
 */
export async function submitRating(input: RatingInput) {
  let breakUntil: number | null = null;
  let sinceBreak: number | null = null;
  let alreadyDone = false;
  const res = await run(async () => {
    // The rater waits on this before the next item opens, so database round trips are kept to three:
    // session + item together, the study, then one write.
    const ref = col.assignments().doc(input.assignmentId);
    const [s, snap] = await Promise.all([assertStaff(), ref.get()]);
    const a = snap.data() as Omit<Assignment, "id"> | undefined;
    if (!a || a.raterId !== s.uid) throw new Error("This item isn't assigned to you");
    if (a.status !== "pending") {
      alreadyDone = true;
      throw new Error("Already submitted");
    }
    // The break lives on this rater's own user record (s.uid), so it never affects anyone else.
    const now = Date.now();
    const running = breakRunning(s.user, now);
    if (running) {
      breakUntil = running;
      throw new Error("Please finish your break before rating the next paragraph");
    }
    const study = await getStudy(a.studyId);
    if (!study) throw new Error("This study no longer exists");
    if (!study.open) throw new Error("This study has been closed by the research team");

    // Only a Sinhala main-study paragraph can be marked unscorable; then every other answer stays blank.
    const unscorable = study.script === "si" && input.unscorable === true;
    const unscorableReason = unscorable ? String(input.unscorableReason ?? "").trim().slice(0, 500) : "";
    if (unscorable && !unscorableReason) throw new Error("ඇගයිය නොහැකි වීමට හේතුව ලියන්න");
    if (!unscorable && !inScale(input.overall, study.overallScale)) throw new Error("Choose a score");
    const base = {
      studyId: study.id,
      studyType: study.type,
      assignmentId: input.assignmentId,
      raterId: s.uid,
      sampleId: a.sampleId,
      script: a.script,
      kind: a.kind,
      batch: a.batch ?? null,
      position: a.position,
      overall: unscorable ? null : (input.overall as number),
      durationMs: Math.max(0, Math.round(Number(input.durationMs) || 0)),
      comment: String(input.comment ?? "").slice(0, 1000),
      submittedAt: Date.now(),
    };

    let rating: Omit<Rating, "id">;
    if (unscorable) {
      rating = {
        ...base,
        legibility: null,
        criterionScores: {},
        regions: [],
        notApplicable: [],
        copyError: input.copyError === true,
        unscorable: true,
        unscorableReason,
        rubricVersion: rubricVersionFor(study.script),
      };
    } else {
      if (!inScale(input.legibility, study.legibilityScale ?? { min: 1, max: 5 })) throw new Error("Choose a legibility score");
      const criteria = criteriaFor(study.script);
      const rubric = formRubric(study.script);
      // Only rubrics with a "not applicable" answer (Sinhala) accept it.
      const na = new Set(rubric.choices?.na ? (input.notApplicable ?? []).filter((k) => criteria.some((c) => c.id === k)) : []);
      const scores: Record<string, number> = {};
      for (const c of criteria) {
        if (na.has(c.id)) continue;
        const v = input.criterionScores?.[c.id];
        if (!inScale(v, { min: c.scaleMin, max: c.scaleMax })) throw new Error(`Answer “${c.labelEn}”`);
        scores[c.id] = v as number;
      }
      // Box tags, flags and letter parts follow the study's script (Sinhala A1–A8, Tamil C1–C8, D1, D2).
      const keyOf = new Map(criteria.map((c) => [c.id, c.key]));
      const flags = new Set<string>(rubric.flags.map((f) => f.value));
      const parts = new Set(rubric.parts.map((p) => p.value));
      const regions: Region[] = (input.regions ?? []).slice(0, 100).map((g) => {
        const flag = g.flag && flags.has(g.flag) ? g.flag : null;
        if (!flag && !keyOf.has(g.criterionId)) throw new Error("Every region needs a criterion");
        const tags = flag ? null : rubric.issueTags[keyOf.get(g.criterionId)!];
        const issueTag = g.issueTag && tags?.some((t) => t.value === g.issueTag) ? g.issueTag : null;
        const part = !flag && keyOf.get(g.criterionId) === rubric.partsKey && g.part && parts.has(g.part) ? g.part : null;
        return {
          criterionId: flag ? "" : g.criterionId,
          ...clampBox(g),
          note: String(g.note ?? "").slice(0, 300),
          issueTag,
          part,
          severity: g.severity === 3 ? 3 : 2,
          flag,
        };
      });
      rating = {
        ...base,
        legibility: input.legibility as number,
        criterionScores: scores,
        regions,
        ...(study.script === "si" ? { notApplicable: [...na], copyError: input.copyError === true, unscorable: false, unscorableReason: "" } : {}),
        // The form shown is fixed in code, so the version is the current one for the script (not the study's).
        rubricVersion: rubricVersionFor(study.script),
      };
    }

    // One atomic write instead of a transaction: it only goes through if the item is unchanged since it was
    // read above (still pending, not removed), so a double click or a parallel submit can't save twice.
    const batch = db().batch();
    batch.create(col.ratings().doc(newId()), rating);
    batch.update(ref, { status: "done" }, { lastUpdateTime: snap.updateTime! });
    // Count toward the required break; the session already holds the user record, so this costs no extra read.
    const counted = afterRating(s.user, now);
    batch.update(col.users().doc(s.uid), { ...counted.update });
    try {
      await batch.commit();
    } catch (e) {
      const code = (e as { code?: number }).code;
      if (code !== 9 /* FAILED_PRECONDITION */ && code !== 5 /* NOT_FOUND */) throw e;
      const fresh = (await ref.get()).data();
      alreadyDone = !!fresh;
      throw new Error(fresh ? "Already submitted" : "This item was removed by the research team");
    }
    breakUntil = counted.breakUntil;
    sinceBreak = counted.sinceBreak;
    // No revalidatePath here: the form moves on to the next item itself.
  });
  // run() never returns null; spreading keeps the return type non-null for the forms.
  return { ...res, breakUntil, sinceBreak, alreadyDone };
}

/** Records whether the rater took the short tour or skipped it (kept for analysis). */
export async function recordTraining(choice: "done" | "skipped") {
  return run(async () => {
    const s = await assertStaff();
    if (choice !== "done" && choice !== "skipped") throw new Error("Bad choice");
    // A rater who took the tour once stays "done".
    if (s.user.training === "done") return;
    await col.users().doc(s.uid).update({ training: choice });
  });
}

/** The reader recognised the writer (their own, family or a friend): leave the item unrated. */
export async function skipItem(assignmentId: string) {
  return run(async () => {
    const s = await assertStaff();
    const ref = col.assignments().doc(assignmentId);
    await db().runTransaction(async (tx) => {
      const a = (await tx.get(ref)).data() as Omit<Assignment, "id"> | undefined;
      if (!a || a.raterId !== s.uid) throw new Error("This item isn't assigned to you");
      const study = (await tx.get(col.studies().doc(a.studyId))).data();
      if (!study || !isSupportedStudy(study)) throw new Error("This study no longer exists");
      if (a.status !== "pending") return;
      tx.update(ref, { status: "skipped" });
    });
  });
}

/** Main study: gives the reader another form of samples. Returns where to go next, or a message when none are left. */
export async function requestMoreBatch(studyId: string): Promise<{ next?: string; error?: string }> {
  try {
    const s = await assertStaff();
    const study = await getStudy(studyId);
    // A paused link takes no new work; readers can still finish the form they have.
    if (!study || !study.open || !study.publicOpen || study.type !== "rubric") return { error: "closed" };
    // Accounts studies: every sample was handed out at sign-in.
    if (isAccountsStudy(study)) return { error: "full" };
    const n = await assignNextBatch(study, s.uid);
    if (!n) return { error: "full" };
    return { next: `/rate/next?study=${study.id}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}
