import "server-only";
import { createHash } from "node:crypto";
import { planBatch, type BatchItem, type CoverageItem, type NewAssignment } from "./assign";
import { col, db, getSamplesByIds, listAssignments } from "./data";
import { isAccountsStudy, isSupportedStudy, MAIN_DEFAULTS, type Assignment, type Sample, type Study } from "./types";

/** Anyone with the link can sign up (link studies only; accounts studies use raterLoginOpen). */
export const publicLinkOpen = (s: Study | null): s is Study =>
  !!s && isSupportedStudy(s) && !isAccountsStudy(s) && s.open && !!s.publicOpen && !!s.publicToken;

/** Accounts study: its raters can sign in at the link while the study is open. */
export const raterLoginOpen = (s: Study | null): s is Study => !!s && isSupportedStudy(s) && isAccountsStudy(s) && s.open && !!s.publicToken;

/** Whether this user was added to this accounts study. */
export const isStudyRater = (s: Study, uid: string) => isAccountsStudy(s) && (s.raterIds ?? []).includes(uid);

/** The study's samples that can be handed out (withdrawn and rejected scans never are). */
export async function usableStudySamples(study: Study): Promise<Sample[]> {
  return (await getSamplesByIds(study.sampleIds)).filter((s) => s.imagePath && s.status !== "excluded" && s.status !== "rejected");
}

/**
 * Same reader + study + position always gives the same item ID, so if one reader's join runs twice at once
 * (double click, retry on a slow connection) the second one can't create a duplicate queue.
 */
const itemId = (studyId: string, uid: string, position: number) =>
  createHash("sha256").update(`${studyId}:${uid}:${position}`).digest("base64url").slice(0, 20);

/** Form size for a main study: perReader if set, otherwise 10. */
export const formSize = (study: Study) => (study.perReader && study.perReader > 0 ? study.perReader : MAIN_DEFAULTS.formSize);
export const maxPerSample = (study: Study) => (study.maxPerSample === undefined ? MAIN_DEFAULTS.maxPerSample : study.maxPerSample);

/**
 * Gives a reader their samples in a public study (only the first time; later visits keep their queue).
 * Returns how many items they have in the study.
 */
export async function assignPublicReader(study: Study, uid: string): Promise<number> {
  if (!isSupportedStudy(study)) throw new Error("Study not found");
  const mine = await listAssignments({ studyId: study.id, raterId: uid });
  if (mine.length) return mine.length;
  return assignNextBatch(study, uid);
}

/**
 * Main study: hands a reader their next form (10 samples by default, least-rated first, text 1 then text 2).
 * Returns how many new items they got (0 when every sample is full or they have rated them all).
 * If they still have an unfinished form, nothing new is added and its remaining count is returned.
 */
export async function assignNextBatch(study: Study, uid: string): Promise<number> {
  const next = await planNextBatch(study, uid);
  if (next.open) return next.open;
  if (!next.planned.length) return 0;
  const written = await writeItems(study, uid, next.planned);
  return written ?? (await listAssignments({ studyId: study.id, raterId: uid })).filter((a) => a.status === "pending").length;
}

/**
 * Main study: how many paragraphs the reader's next form would have (repeats included, as the form counts them),
 * without handing it out. 0 when every sample is full or they have rated them all.
 */
export async function nextBatchCount(study: Study, uid: string): Promise<number> {
  const next = await planNextBatch(study, uid);
  return next.open || next.planned.length;
}

/** The reader's next form as assignNextBatch would write it, or the size of the form they still have open. */
async function planNextBatch(study: Study, uid: string): Promise<{ open: number; planned: BatchItem[] }> {
  if (!isSupportedStudy(study)) throw new Error("Study not found");
  const snap = await col
    .assignments()
    .where("studyId", "==", study.id)
    .select("raterId", "sampleId", "kind", "status", "position", "createdAt", "batch")
    .get();
  const existing = snap.docs.map((d) => d.data() as CoverageItem);
  const open = existing.filter((a) => a.raterId === uid && a.status === "pending").length;
  if (open) return { open, planned: [] };
  const samples = (await usableStudySamples(study)).map((s) => ({
    id: s.id,
    part: s.part ?? null,
    writerId: s.writerId,
  }));
  const planned = planBatch({
    samples,
    readerId: uid,
    existing,
    batchSize: formSize(study),
    maxPerSample: maxPerSample(study),
    seed: `${study.id}:${uid}:${existing.filter((a) => a.raterId === uid).length}`,
    repeatFraction: (study.repeatPct ?? 0) / 100,
    now: Date.now(),
  });
  return { open: 0, planned };
}

/**
 * Accounts study: gives a rater every usable sample of the study they don't have yet, in one queue
 * (main study: text 1 block, then text 2 block, with blinded repeats). Safe to call again, e.g. after samples are added:
 * only the missing ones are appended after what they have. Returns how many items they now have still to rate.
 */
export async function assignAllSamples(study: Study, uid: string): Promise<number> {
  if (!isSupportedStudy(study)) throw new Error("Study not found");
  const mine = await listAssignments({ studyId: study.id, raterId: uid });
  const had = new Set(mine.map((a) => a.sampleId));
  const missing = (await usableStudySamples(study)).filter((s) => !had.has(s.id));
  const pending = () => mine.filter((a) => a.status === "pending").length;
  if (!missing.length) return pending();
  const existing = mine.map((a) => ({ ...a, batch: a.batch ?? 1 }));
  const seed = `${study.id}:${uid}:${mine.length}`;
  const planned = planBatch({
    samples: missing.map((s) => ({ id: s.id, part: s.part ?? null, writerId: s.writerId })),
    readerId: uid,
    existing,
    batchSize: missing.length,
    maxPerSample: null, // every rater rates every sample
    seed,
    repeatFraction: (study.repeatPct ?? 0) / 100,
    now: Date.now(),
  });
  await writeItems(study, uid, planned);
  return (await listAssignments({ studyId: study.id, raterId: uid })).filter((a) => a.status === "pending").length;
}

/** Writes planned items. Returns null if another request already wrote this reader's items at these positions. */
async function writeItems(study: Study, uid: string, planned: (NewAssignment & { batch?: number })[]): Promise<number | null> {
  const now = Date.now();
  for (let i = 0; i < planned.length; i += 450) {
    const batch = db().batch();
    for (const a of planned.slice(i, i + 450)) {
      const doc: Omit<Assignment, "id"> = { ...a, studyId: study.id, script: study.script, status: "pending", createdAt: now };
      const ref = col.assignments().doc(itemId(study.id, uid, a.position));
      // create() fails if the first item already exists, i.e. another request is setting up this reader.
      if (i === 0) batch.create(ref, doc);
      else batch.set(ref, doc);
    }
    try {
      await batch.commit();
    } catch (e) {
      if (i === 0 && (e as { code?: number }).code === 6 /* ALREADY_EXISTS */) return null;
      throw e;
    }
  }
  return planned.length;
}
