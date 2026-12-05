"use server";

import { randomInt } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth";
import { col, db, getStudy } from "@/lib/data";
import { adminAuth } from "@/lib/firebase/admin";
import { assignAllSamples } from "@/lib/public";
import { cleanUsername, raterEmail, usernameFromName } from "@/lib/rater-login";
import { isAccountsStudy, type Study, type UserDoc } from "@/lib/types";

/**
 * Rater logins for accounts studies: a name, a username and a password, made by an admin. A rater can be in several
 * studies; each study they're added to gives them all of its samples.
 */

type Result<T = object> = ({ ok: true } & T) | { ok?: false; error: string };
const fail = (e: unknown) => ({ error: e instanceof Error ? e.message : String(e) });

/** Easy to read out and type on a phone: lower-case letters and digits, no look-alikes (l/1, o/0). */
const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const newPassword = (len = 8) => Array.from({ length: len }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");

async function accountsStudy(id: string): Promise<Study> {
  const s = await getStudy(id);
  if (!s) throw new Error("Study not found");
  if (!isAccountsStudy(s)) throw new Error("This survey uses its public link, not rater logins");
  return s;
}

/** Adds the user to the study and hands them every sample. */
async function joinStudy(study: Study, uid: string) {
  await col.studies().doc(study.id).update({ raterIds: FieldValue.arrayUnion(uid) });
  const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
  if (user && !user.scripts.includes(study.script)) await col.users().doc(uid).update({ scripts: [...user.scripts, study.script] });
  await assignAllSamples(study, uid);
}

/**
 * Makes a new rater login and adds it to the study. With no username, one is made from the name ("nimal", "nimal2", …).
 * The password is returned once and never stored.
 */
export async function createStudyRater(
  studyId: string,
  input: { name: string; username?: string },
): Promise<Result<{ uid: string; username: string; password: string }>> {
  try {
    await assertAdmin();
    const study = await accountsStudy(studyId);
    const displayName = String(input.name ?? "").trim().slice(0, 80);
    if (!displayName) throw new Error("Enter the rater's name");
    const typed = String(input.username ?? "").trim();
    const chosen = typed ? cleanUsername(typed) : null;
    if (typed && !chosen) throw new Error("Usernames are 2–30 characters: a–z, 0–9, dot, dash or underscore");

    const password = newPassword();
    const auth = adminAuth();
    const base = chosen ?? usernameFromName(displayName);
    let username = "";
    let uid = "";
    // A typed username must be free; a suggested one gets a number added until it is.
    for (let i = 1; i <= (chosen ? 1 : 50) && !uid; i++) {
      const candidate = i === 1 ? base : `${base}${i}`;
      try {
        uid = (await auth.createUser({ email: raterEmail(candidate), password, displayName })).uid;
        username = candidate;
      } catch (e) {
        if ((e as { code?: string }).code !== "auth/email-already-exists") throw e;
      }
    }
    if (!uid) throw new Error(chosen ? `The username “${chosen}” is taken. Pick another, or add the existing rater instead.` : "Couldn't find a free username");

    const ref = col.users().doc(uid);
    const counter = col.counters().doc("raters");
    await db().runTransaction(async (tx) => {
      const n = ((await tx.get(counter)).data()?.nextNumber as number | undefined) ?? 1;
      const doc: UserDoc = {
        email: raterEmail(username),
        displayName,
        username,
        role: "rater",
        scripts: [study.script],
        active: true,
        alias: `R${String(n).padStart(2, "0")}`,
        createdAt: Date.now(),
      };
      tx.set(ref, doc);
      tx.set(counter, { nextNumber: n + 1 }, { merge: true });
    });
    await joinStudy(study, uid);
    revalidatePath("/admin", "layout");
    return { ok: true, uid, username, password };
  } catch (e) {
    return fail(e);
  }
}

/** Adds raters who already have a login (e.g. from an earlier study). */
export async function addRatersToStudy(studyId: string, uids: string[]): Promise<Result<{ added: number }>> {
  try {
    await assertAdmin();
    const study = await accountsStudy(studyId);
    const have = new Set(study.raterIds ?? []);
    let added = 0;
    for (const uid of [...new Set(uids)].filter((u) => !have.has(u))) {
      const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
      if (!user?.username || !user.active) continue;
      await joinStudy(study, uid);
      added++;
    }
    revalidatePath("/admin", "layout");
    return { ok: true, added };
  } catch (e) {
    return fail(e);
  }
}

/** New password for a rater login (shown once). Their saved answers and progress stay. */
export async function resetRaterPassword(uid: string): Promise<Result<{ username: string; password: string }>> {
  try {
    await assertAdmin();
    const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
    if (!user?.username) throw new Error("This reader has no rater login");
    const password = newPassword();
    await adminAuth().updateUser(uid, { password });
    await adminAuth().revokeRefreshTokens(uid);
    return { ok: true, username: user.username, password };
  } catch (e) {
    return fail(e);
  }
}
