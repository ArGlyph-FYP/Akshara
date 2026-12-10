import "server-only";
import { col, indexed, raterQueue } from "./data";
import { isAccountsStudy, type Assignment, type Study } from "./types";

/**
 * Reads of a rater's queue that load only the few items a page needs, instead of the whole queue
 * (an accounts-study rater can have hundreds of items, and Firestore bills every document read).
 * The ordered queries need the composite indexes in firestore.indexes.json; until those are deployed
 * they fall back to reading the whole queue, so nothing breaks in the meantime.
 */

const asItem = (d: FirebaseFirestore.QueryDocumentSnapshot) => ({ id: d.id, ...d.data() }) as Assignment;
const mine = (raterId: string, studyId: string) =>
  col.assignments().where("raterId", "==", raterId).where("studyId", "==", studyId);
const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;

/** The rater's first unfinished item in the study, or null. */
export async function firstPending(raterId: string, studyId: string): Promise<Assignment | null> {
  return indexed(
    async () => {
      const snap = await mine(raterId, studyId).where("status", "==", "pending").orderBy("position").limit(1).get();
      return snap.empty ? null : asItem(snap.docs[0]);
    },
    async () => (await raterQueue(raterId, studyId)).next,
  );
}

/** Whether the rater has any item in the study. */
export async function hasItems(raterId: string, studyId: string): Promise<boolean> {
  return !(await mine(raterId, studyId).limit(1).get()).empty;
}

/** How many items the rater rated (not skipped, not blinded repeats). Two cheap count queries. */
export async function ratedCount(raterId: string, studyId: string): Promise<number> {
  const done = mine(raterId, studyId).where("status", "==", "done");
  const [all, repeats] = await Promise.all([count(done), count(done.where("kind", "==", "repeat"))]);
  return all - repeats;
}

export interface ItemContext {
  /** 1-based place of the item in its form (accounts studies: in the whole queue). */
  position: number;
  total: number;
  /** The item shown before this one in the form, if any. */
  prev: Assignment | null;
  /** The next unfinished item to preload, if any. */
  after: Assignment | null;
}

/**
 * Where an item sits in the rater's queue: its place in the form, the item before it, and the next one to do.
 * Link studies read only the item's 10-sample form; accounts studies use counts and two one-item queries.
 */
export async function itemContext(a: Assignment, study: Study): Promise<ItemContext> {
  if (!isAccountsStudy(study) && a.batch != null) {
    const snap = await mine(a.raterId, a.studyId).where("batch", "==", a.batch).get();
    const form = snap.docs.map(asItem).sort((x, y) => x.position - y.position);
    const at = form.findIndex((x) => x.id === a.id);
    return {
      position: at + 1,
      total: form.length,
      prev: at > 0 ? form[at - 1] : null,
      // Only one form has unfinished items at a time; past its end /rate/next decides where to go.
      after: form.find((x) => x.status === "pending" && x.id !== a.id) ?? null,
    };
  }
  if (isAccountsStudy(study)) {
    return indexed(
      async () => {
        const q = mine(a.raterId, a.studyId);
        const [total, before, prev, pending] = await Promise.all([
          count(q),
          count(q.where("position", "<", a.position)),
          q.where("position", "<", a.position).orderBy("position", "desc").limit(1).get(),
          q.where("status", "==", "pending").orderBy("position").limit(2).get(),
        ]);
        return {
          position: before + 1,
          total,
          prev: prev.empty ? null : asItem(prev.docs[0]),
          after: pending.docs.map(asItem).find((x) => x.id !== a.id) ?? null,
        };
      },
      () => fromWholeQueue(a, true),
    );
  }
  // Older items saved before forms had a number.
  return fromWholeQueue(a, false);
}

async function fromWholeQueue(a: Assignment, accounts: boolean): Promise<ItemContext> {
  const { items } = await raterQueue(a.raterId, a.studyId);
  const batch = a.batch ?? 1;
  const form = accounts ? items : items.filter((x) => (x.batch ?? 1) === batch);
  const at = form.findIndex((x) => x.id === a.id);
  return {
    position: at + 1,
    total: form.length,
    prev: at > 0 ? form[at - 1] : null,
    after: items.find((x) => x.status === "pending" && x.id !== a.id) ?? null,
  };
}
