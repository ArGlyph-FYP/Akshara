import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterRating, breakRunning, formatLeft, LONG_BREAK_EVERY, LONG_BREAK_MS } from "@/lib/breaks";

vi.mock("server-only", () => ({}));

/**
 * In-memory stand-in for Firestore, just big enough for submitRating: users, assignments (with an update time for
 * the batch precondition) and ratings. Each request reads the signed-in rater's own users doc, like getSession.
 */
const store = vi.hoisted(() => ({
  users: new Map<string, Record<string, unknown>>(),
  assignments: new Map<string, { data: Record<string, unknown>; version: number }>(),
  ratings: [] as Record<string, unknown>[],
  current: "",
}));

vi.mock("@/lib/auth", () => ({
  assertStaff: async () => ({ kind: "staff", uid: store.current, user: structuredClone(store.users.get(store.current)) }),
}));
vi.mock("@/lib/public", () => ({ assignNextBatch: async () => null }));
// Form wording (JSX) isn't needed by the unscorable path these tests submit.
vi.mock("@/lib/rubric/form", () => ({ formRubric: () => ({}) }));
vi.mock("@/lib/data", () => {
  type Ref = { kind: "users" | "assignments" | "ratings"; id: string };
  const ref = (kind: Ref["kind"]) => ({
    doc: (id: string) => ({
      kind,
      id,
      get: async () => {
        const a = store.assignments.get(id);
        return { data: () => (a ? structuredClone(a.data) : undefined), updateTime: a?.version };
      },
    }),
  });
  return {
    col: { users: () => ref("users"), assignments: () => ref("assignments"), ratings: () => ref("ratings") },
    criteriaFor: () => [],
    getStudy: async (id: string) => ({ id, type: "main", script: "si", open: true, overallScale: { min: 1, max: 10 } }),
    db: () => {
      const ops: (() => void)[] = [];
      const checks: (() => void)[] = [];
      return {
        create: (r: Ref, data: Record<string, unknown>) => ops.push(() => store.ratings.push({ id: r.id, ...data })),
        update: (r: Ref, data: Record<string, unknown>, pre?: { lastUpdateTime: number }) => {
          if (r.kind === "assignments") {
            checks.push(() => {
              if (store.assignments.get(r.id)?.version !== pre?.lastUpdateTime) throw Object.assign(new Error("stale"), { code: 9 });
            });
            ops.push(() => {
              const a = store.assignments.get(r.id)!;
              store.assignments.set(r.id, { data: { ...a.data, ...data }, version: a.version + 1 });
            });
          } else ops.push(() => store.users.set(r.id, { ...store.users.get(r.id), ...data }));
        },
        commit: async () => {
          checks.forEach((c) => c());
          ops.forEach((o) => o());
        },
        batch() {
          return this;
        },
      };
    },
  };
});

const { submitRating } = await import("@/app/rate/actions");

const NOW = Date.UTC(2026, 11, 10, 9, 0, 0);
/** Enough paragraphs for a few blocks, whatever LONG_BREAK_EVERY is. */
const MANY = 3 * LONG_BREAK_EVERY;
/** "40 then 10" from the request, scaled: most of a block, a pause, then the rest. */
const BEFORE = LONG_BREAK_EVERY - 10;

function rater(uid: string, items: number) {
  store.users.set(uid, { role: "rater", active: true, scripts: ["si"], alias: uid });
  for (let i = 1; i <= items; i++) {
    store.assignments.set(`${uid}-${i}`, {
      data: { raterId: uid, studyId: "st", sampleId: `s${i}`, script: "si", kind: "normal", status: "pending", position: i },
      version: 1,
    });
  }
  return { uid, next: 1 };
}

/** One rating as this rater (an unscorable answer keeps the input short). */
async function rate(r: { uid: string; next: number }) {
  store.current = r.uid;
  const res = await submitRating({ assignmentId: `${r.uid}-${r.next}`, overall: null, unscorable: true, unscorableReason: "test", durationMs: 1000 });
  if (!res.error) r.next++;
  return res;
}

const user = (uid: string) => store.users.get(uid)!;
const ratingsBy = (uid: string) => store.ratings.filter((x) => x.raterId === uid).length;

describe("afterRating / breakRunning", () => {
  it("counts up and starts a break on the LONG_BREAK_EVERY-th rating", () => {
    expect(afterRating({}, NOW)).toEqual({ update: { ratedSinceBreak: 1, lastRatedAt: NOW }, breakUntil: null, sinceBreak: 1 });
    expect(afterRating({ ratedSinceBreak: LONG_BREAK_EVERY - 2 }, NOW).breakUntil).toBeNull();
    expect(afterRating({ ratedSinceBreak: LONG_BREAK_EVERY - 1 }, NOW)).toEqual({
      update: { ratedSinceBreak: 0, lastRatedAt: NOW, breakUntil: NOW + LONG_BREAK_MS },
      breakUntil: NOW + LONG_BREAK_MS,
      sinceBreak: LONG_BREAK_EVERY,
    });
  });

  it("a pause of a break's length since the last rating restarts the count", () => {
    const at49 = { ratedSinceBreak: LONG_BREAK_EVERY - 1 };
    expect(afterRating({ ...at49, lastRatedAt: NOW - LONG_BREAK_MS }, NOW)).toEqual({
      update: { ratedSinceBreak: 1, lastRatedAt: NOW },
      breakUntil: null,
      sinceBreak: 1,
    });
    // A shorter pause doesn't count as the break.
    expect(afterRating({ ...at49, lastRatedAt: NOW - LONG_BREAK_MS + 1 }, NOW).breakUntil).toBe(NOW + LONG_BREAK_MS);
  });

  it("runs until breakUntil, not after", () => {
    expect(breakRunning({}, NOW)).toBeNull();
    expect(breakRunning({ breakUntil: NOW + 1 }, NOW)).toBe(NOW + 1);
    expect(breakRunning({ breakUntil: NOW }, NOW)).toBeNull();
  });

  it("formats the time left", () => {
    expect(formatLeft(LONG_BREAK_MS)).toBe("30:00");
    expect(formatLeft(61_001)).toBe("1:02");
    expect(formatLeft(-5)).toBe("0:00");
  });
});

describe("submitRating: required break is per rater", () => {
  beforeEach(() => {
    store.users.clear();
    store.assignments.clear();
    store.ratings.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it("puts only the rater who reached the limit on a break; others keep rating", async () => {
    const a = rater("A", MANY);
    const b = rater("B", MANY);
    const c = rater("C", 10);

    // Interleaved, as with several raters working at once.
    for (let i = 0; i < LONG_BREAK_EVERY - 1; i++) {
      expect((await rate(a)).error).toBeUndefined();
      if (i < 30) expect((await rate(b)).error).toBeUndefined();
    }
    const last = await rate(a);
    expect(last.error).toBeUndefined();
    expect(last.breakUntil).toBe(NOW + LONG_BREAK_MS);
    expect(user("A")).toMatchObject({ ratedSinceBreak: 0, breakUntil: NOW + LONG_BREAK_MS });

    // A is refused during the break, and the refused try is neither saved nor counted.
    const refused = await rate(a);
    expect(refused.error).toMatch(/break/i);
    expect(refused.breakUntil).toBe(NOW + LONG_BREAK_MS);
    expect(ratingsBy("A")).toBe(LONG_BREAK_EVERY);
    expect(store.assignments.get(`A-${LONG_BREAK_EVERY + 1}`)!.data.status).toBe("pending");
    expect(user("A").ratedSinceBreak).toBe(0);

    // B and C are untouched by A's break.
    for (let i = 0; i < 5; i++) {
      expect((await rate(b)).error).toBeUndefined();
      expect((await rate(c)).error).toBeUndefined();
    }
    expect(user("B")).toMatchObject({ ratedSinceBreak: 35 });
    expect(user("B").breakUntil).toBeUndefined();
    expect(user("C")).toMatchObject({ ratedSinceBreak: 5 });
    expect(user("C").breakUntil).toBeUndefined();

    // B reaches the limit on B's own count, and A's break is unchanged by it.
    for (let i = 35; i < LONG_BREAK_EVERY - 1; i++) expect((await rate(b)).breakUntil).toBeNull();
    vi.setSystemTime(NOW + 10 * 60 * 1000);
    expect((await rate(b)).breakUntil).toBe(NOW + 10 * 60 * 1000 + LONG_BREAK_MS);
    expect(user("A").breakUntil).toBe(NOW + LONG_BREAK_MS);
    expect((await rate(c)).error).toBeUndefined();

    // After 30 minutes A may rate again and starts a fresh count; B is still resting.
    vi.setSystemTime(NOW + LONG_BREAK_MS);
    expect((await rate(a)).error).toBeUndefined();
    expect(user("A").ratedSinceBreak).toBe(1);
    expect((await rate(b)).error).toMatch(/break/i);
  });

  it("most of a block, away for 30 minutes, then 10 more: no break; the count restarts on return", async () => {
    const a = rater("A", MANY);
    for (let i = 0; i < BEFORE; i++) expect((await rate(a)).breakUntil).toBeNull();
    vi.setSystemTime(NOW + LONG_BREAK_MS);
    for (let i = 0; i < 10; i++) expect((await rate(a)).breakUntil).toBeNull();
    expect(user("A")).toMatchObject({ ratedSinceBreak: 10 });
    expect(user("A").breakUntil).toBeUndefined();
    // The break comes a full block after coming back, not before.
    for (let i = 10; i < LONG_BREAK_EVERY - 1; i++) expect((await rate(a)).breakUntil).toBeNull();
    expect((await rate(a)).breakUntil).toBe(NOW + 2 * LONG_BREAK_MS);
  });

  it("most of a block, away for only 10 minutes, then 10 more: break at the limit", async () => {
    const a = rater("A", MANY);
    for (let i = 0; i < BEFORE; i++) await rate(a);
    vi.setSystemTime(NOW + 10 * 60 * 1000);
    for (let i = 0; i < 9; i++) expect((await rate(a)).breakUntil).toBeNull();
    expect((await rate(a)).breakUntil).toBe(NOW + 10 * 60 * 1000 + LONG_BREAK_MS);
  });

  it("returns each rater's own count since their break, for the short prompt", async () => {
    const a = rater("A", 30);
    const b = rater("B", 30);
    for (let i = 1; i <= 20; i++) expect((await rate(a)).sinceBreak).toBe(i);
    expect((await rate(b)).sinceBreak).toBe(1);
    expect((await rate(a)).sinceBreak).toBe(21);
  });

  it("an item already saved says so, without counting it again", async () => {
    const a = rater("A", 5);
    await rate(a);
    store.current = "A";
    const again = await submitRating({ assignmentId: "A-1", overall: null, unscorable: true, unscorableReason: "test", durationMs: 1 });
    expect(again).toMatchObject({ alreadyDone: true, breakUntil: null });
    expect(ratingsBy("A")).toBe(1);
    expect(user("A").ratedSinceBreak).toBe(1);
  });

  it("one minute short of the break still refuses", async () => {
    const a = rater("A", MANY);
    for (let i = 0; i < LONG_BREAK_EVERY; i++) await rate(a);
    vi.setSystemTime(NOW + LONG_BREAK_MS - 60_000);
    expect((await rate(a)).error).toMatch(/break/i);
    vi.setSystemTime(NOW + LONG_BREAK_MS);
    expect((await rate(a)).error).toBeUndefined();
  });
});
