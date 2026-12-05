import { requireAdmin } from "@/lib/auth";
import { col, listStudies } from "@/lib/data";
import { isAccountsStudy, SCRIPT_LABEL, type UserDoc } from "@/lib/types";
import { currentScript } from "@/lib/script";
import { RatersView, type RaterRow } from "./RatersView";

export const dynamic = "force-dynamic";

/** Rater logins: everyone who can sign in with a username and password, with their details and the surveys they are in. */
export default async function RatersPage() {
  const s = await requireAdmin();
  const script = await currentScript(s.user);
  const [usersSnap, studies] = await Promise.all([col.users().where("role", "==", "rater").get(), listStudies()]);
  const accounts = studies.filter(isAccountsStudy);

  // Items per (study, rater): how many are done out of how many handed out.
  const progress = new Map<string, { done: number; total: number }>();
  await Promise.all(
    accounts.map(async (st) => {
      const snap = await col.assignments().where("studyId", "==", st.id).select("raterId", "status").get();
      for (const d of snap.docs) {
        const key = `${st.id}:${d.get("raterId")}`;
        const p = progress.get(key) ?? { done: 0, total: 0 };
        p.total++;
        if (d.get("status") !== "pending") p.done++;
        progress.set(key, p);
      }
    }),
  );

  const rows: RaterRow[] = usersSnap.docs
    .map((d) => ({ uid: d.id, ...(d.data() as UserDoc) }))
    .filter((u) => u.username)
    .map((u) => ({
      uid: u.uid,
      name: u.displayName,
      username: u.username!,
      alias: u.alias,
      active: u.active,
      age: u.age ?? null,
      occupation: u.occupation ?? null,
      contact: u.contact ?? "",
      nativeReader: u.nativeReader ?? null,
      createdAt: u.createdAt,
      studies: accounts
        .filter((st) => (st.raterIds ?? []).includes(u.uid))
        .map((st) => ({ id: st.id, title: st.title, script: st.script, ...(progress.get(`${st.id}:${u.uid}`) ?? { done: 0, total: 0 }) })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return <RatersView rows={rows} script={script} scriptLabel={SCRIPT_LABEL[script]} />;
}
