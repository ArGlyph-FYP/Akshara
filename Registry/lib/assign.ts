import { seededRandom, shuffle } from "./random";
import type { AssignmentKind } from "./types";

export interface AssignSample {
  id: string;
}

export interface ExistingAssignment {
  raterId: string;
  sampleId: string;
  kind: AssignmentKind;
  position: number;
}

export interface NewAssignment {
  raterId: string;
  sampleId: string;
  kind: AssignmentKind;
  position: number;
}

export interface AssignInput {
  /** Samples of one script that are ready to rate. */
  samples: AssignSample[];
  /** Active raters for that script. */
  raterIds: string[];
  existing: ExistingAssignment[];
  ratersPerSample: number;
  seed: string;
}

export interface AssignResult {
  assignments: NewAssignment[];
  warnings: string[];
}

/**
 * Plans new rating assignments for one script, adding to what already exists:
 * - each sample is topped up to `ratersPerSample` distinct raters, least-loaded raters first
 * The plan is deterministic for a given seed. No repeats are planned; "repeat" items exist only in older studies.
 */
export function planAssignments(input: AssignInput): AssignResult {
  const rand = seededRandom(input.seed);
  const warnings: string[] = [];
  const raterIds = [...new Set(input.raterIds)];

  if (raterIds.length === 0) {
    return { assignments: [], warnings: ["No active raters for this script."] };
  }

  const has = new Set<string>(); // raterId:sampleId for every non-repeat item (repeats: older studies only)
  const coverage = new Map<string, Set<string>>(); // sampleId -> raters (normal)
  const load = new Map<string, number>(raterIds.map((r) => [r, 0]));
  const maxPos = new Map<string, number>(raterIds.map((r) => [r, -1]));

  for (const a of input.existing) {
    maxPos.set(a.raterId, Math.max(maxPos.get(a.raterId) ?? -1, a.position));
    if (a.kind === "repeat") continue;
    has.add(`${a.raterId}:${a.sampleId}`);
    if (a.kind === "normal") {
      if (!coverage.has(a.sampleId)) coverage.set(a.sampleId, new Set());
      coverage.get(a.sampleId)!.add(a.raterId);
      if (load.has(a.raterId)) load.set(a.raterId, load.get(a.raterId)! + 1);
    }
  }

  const newNormals = new Map<string, string[]>(raterIds.map((r) => [r, []]));

  const target = Math.max(1, Math.floor(input.ratersPerSample));
  let short = 0;
  for (const s of shuffle(input.samples, rand)) {
    const covered = coverage.get(s.id) ?? new Set<string>();
    const need = target - covered.size;
    if (need <= 0) continue;
    const candidates = raterIds
      .filter((r) => !covered.has(r) && !has.has(`${r}:${s.id}`))
      .map((r) => ({ r, load: load.get(r)!, tie: rand() }))
      .sort((a, b) => a.load - b.load || a.tie - b.tie)
      .slice(0, need);
    if (candidates.length < need) short++;
    for (const { r } of candidates) {
      newNormals.get(r)!.push(s.id);
      load.set(r, load.get(r)! + 1);
    }
  }
  if (short > 0) {
    warnings.push(
      `${short} sample(s) could not reach ${target} raters because only ${raterIds.length} rater(s) are available.`,
    );
  }

  const assignments: NewAssignment[] = [];
  for (const r of raterIds) {
    const normals = shuffle(newNormals.get(r)!, rand);
    const base = maxPos.get(r)! + 1;
    normals.forEach((sampleId, i) => assignments.push({ raterId: r, sampleId, kind: "normal", position: base + i }));
  }

  return { assignments, warnings };
}

/**
 * Manual mode: every chosen rater gets every chosen sample they don't already have in this study.
 * They come in a per-rater random order, appended after each rater's existing queue.
 */
export function planAllToAll(input: {
  samples: AssignSample[];
  raterIds: string[];
  existing: ExistingAssignment[];
  seed: string;
}): NewAssignment[] {
  const rand = seededRandom(input.seed);
  const out: NewAssignment[] = [];
  for (const r of [...new Set(input.raterIds)]) {
    const mine = input.existing.filter((a) => a.raterId === r);
    const have = new Set(mine.filter((a) => a.kind !== "repeat").map((a) => a.sampleId));
    const base = mine.reduce((m, a) => Math.max(m, a.position), -1) + 1;
    const todo = input.samples.filter((s) => !have.has(s.id));
    shuffle(todo, rand).forEach((s, i) => out.push({ raterId: r, sampleId: s.id, kind: "normal", position: base + i }));
  }
  return out;
}

export interface BatchSample {
  id: string;
  /** Paragraph number of a split form page: 1 = text 1, 2 = text 2 (null = whole page, treated as text 1). */
  part: number | null;
  writerId: string;
}

/** Items of a study, as far as coverage is concerned. */
export interface CoverageItem {
  raterId: string;
  sampleId: string;
  kind: AssignmentKind;
  status: "pending" | "done" | "skipped";
  position: number;
  createdAt: number;
  batch?: number;
}

export interface BatchItem extends NewAssignment {
  batch: number;
}

/** Pending items older than this no longer hold a sample's place (the reader most likely left). */
export const STALE_PENDING_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * How many readers each sample has: done ratings, plus pending items handed out recently.
 * Repeats (and items of the old "anchor" kind) don't count, and skipped items (reader recognised the writer) don't either.
 */
export function sampleCoverage(items: CoverageItem[], now: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of items) {
    if (a.kind !== "normal") continue;
    if (a.status === "skipped") continue;
    if (a.status === "pending" && now - a.createdAt > STALE_PENDING_MS) continue;
    out.set(a.sampleId, (out.get(a.sampleId) ?? 0) + 1);
  }
  return out;
}

/**
 * Main study: plans one reader's next form (default 10 samples).
 * - Half text 1 (part 1), half text 2 (part 2); if one text runs short the other fills in.
 * - Least-covered samples first, random among ties; samples at `maxPerSample` are not handed out.
 * - Avoids both paragraphs of one writer in the same form when other samples are available.
 * - Order: the text-1 block, then the text-2 block, each shuffled. No repeats.
 */
export function planBatch(input: {
  samples: BatchSample[];
  readerId: string;
  /** Every item of the study (all readers). */
  existing: CoverageItem[];
  batchSize: number;
  maxPerSample: number | null;
  seed: string;
  now: number;
}): BatchItem[] {
  const rand = seededRandom(input.seed);
  const coverage = sampleCoverage(input.existing, input.now);
  const mineAll = input.existing.filter((a) => a.raterId === input.readerId);
  const had = new Set(mineAll.map((a) => a.sampleId));
  const batch = mineAll.reduce((m, a) => Math.max(m, a.batch ?? 1), 0) + 1;
  const base = mineAll.reduce((m, a) => Math.max(m, a.position), -1) + 1;
  const size = Math.max(1, Math.floor(input.batchSize));
  const cap = input.maxPerSample && input.maxPerSample > 0 ? input.maxPerSample : Infinity;

  const open = input.samples
    .filter((s) => !had.has(s.id) && (coverage.get(s.id) ?? 0) < cap)
    .map((s) => ({ s, cov: coverage.get(s.id) ?? 0, tie: rand() }))
    .sort((a, b) => a.cov - b.cov || a.tie - b.tie)
    .map((x) => x.s);
  const text1 = open.filter((s) => s.part !== 2);
  const text2 = open.filter((s) => s.part === 2);

  const writers = new Set<string>();
  const picked = new Set<string>();
  /** Takes up to n from a list in order, skipping writers already in the form unless `allowSameWriter`. */
  const take = (list: BatchSample[], n: number, allowSameWriter: boolean) => {
    const out: BatchSample[] = [];
    for (const s of list) {
      if (out.length >= n) break;
      if (picked.has(s.id)) continue;
      if (!allowSameWriter && writers.has(s.writerId)) continue;
      out.push(s);
      picked.add(s.id);
      writers.add(s.writerId);
    }
    return out;
  };
  const half1 = Math.ceil(size / 2);
  const half2 = size - half1;
  const a1 = take(text1, half1, false);
  const a2 = take(text2, half2, false);
  const missing = () => size - a1.length - a2.length;
  // Still short: allow the same writer, then let the other text fill the gap.
  a1.push(...take(text1, half1 - a1.length, true));
  a2.push(...take(text2, half2 - a2.length, true));
  for (const [list, got] of [[text1, a1], [text2, a2]] as const) {
    got.push(...take(list, missing(), false));
    got.push(...take(list, missing(), true));
  }

  const block1 = shuffle(a1.map((s) => s.id), rand);
  const block2 = shuffle(a2.map((s) => s.id), rand);
  return [...block1, ...block2].map((sampleId, i) => ({ raterId: input.readerId, sampleId, kind: "normal" as const, position: base + i, batch }));
}
