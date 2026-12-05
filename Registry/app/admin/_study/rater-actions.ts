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

/** Profile details an admin can record for a rater (all optional except the name). */
export interface RaterProfile {
  name: string;
  age?: number | null;
  occupation?: string;
  contact?: string;
  nativeReader?: boolean | null;
}

const AGE_GROUPS = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
const ageGroupOf = (age: number) => AGE_GROUPS[age < 25 ? 0 : age < 35 ? 1 : age < 45 ? 2 : age < 55 ? 3 : age < 65 ? 4 : 5];

/** Cleans a profile into the fields stored on the user (an empty value clears the field). */
function cleanProfile(p: RaterProfile) {
  const displayName = String(p.name ?? "").trim().slice(0, 80);
  if (!displayName) throw new Error("Enter the rater's name");
  const age = p.age === null || p.age === undefined || String(p.age) === "" ? null : Number(p.age);
  if (age !== null && (!Number.isInteger(age) || age < 10 || age > 100)) throw new Error("Age must be a whole number from 10 to 100");
  return {
    displayName,
    age,
    ageGroup: age === null ? null : ageGroupOf(age),
    occupation: String(p.occupation ?? "").trim().slice(0, 120),
    contact: String(p.contact ?? "").trim().slice(0, 120),
    nativeReader: typeof p.nativeReader === "boolean" ? p.nativeReader : null,
  };
}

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
 * Makes a new rater login (Raters tab). With no username, one is made from the name ("nimal", "nimal2", …).
 * The password is returned once and never stored. The rater joins studies later, from each study's page.
 */
export async function createRater(
  input: RaterProfile & { username?: string; password?: string },
): Promise<Result<{ uid: string; username: string; password: string }>> {
  try {
    await assertAdmin();
    const profile = cleanProfile(input);
    const { displayName } = profile;
    const typed = String(input.username ?? "").trim();
    const chosen = typed ? cleanUsername(typed) : null;
    if (typed && !chosen) throw new Error("Usernames are 2–30 characters: a–z, 0–9, dot, dash or underscore");

    const typedPassword = String(input.password ?? "").trim();
    if (typedPassword && typedPassword.length < 6) throw new Error("A password needs at least 6 characters");
    const password = typedPassword || newPassword();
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
    if (!uid) throw new Error(chosen ? `The username “${chosen}” is taken. Pick another.` : "Couldn't find a free username");

    const ref = col.users().doc(uid);
    const counter = col.counters().doc("raters");
    await db().runTransaction(async (tx) => {
      const n = ((await tx.get(counter)).data()?.nextNumber as number | undefined) ?? 1;
      const doc: UserDoc = {
        email: raterEmail(username),
        displayName,
        username,
        contact: profile.contact,
        age: profile.age,
        ageGroup: profile.ageGroup,
        occupation: profile.occupation,
        nativeReader: profile.nativeReader,
        role: "rater",
        scripts: [],
        active: true,
        alias: `R${String(n).padStart(2, "0")}`,
        createdAt: Date.now(),
      };
      tx.set(ref, doc);
      tx.set(counter, { nextNumber: n + 1 }, { merge: true });
    });
    revalidatePath("/admin", "layout");
    return { ok: true, uid, username, password };
  } catch (e) {
    return fail(e);
  }
}

/** Turns a rater login off (they can't sign in; their answers stay) or back on. */
export async function setRaterActive(uid: string, active: boolean): Promise<Result> {
  try {
    await assertAdmin();
    const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
    if (!user?.username) throw new Error("This reader has no rater login");
    await col.users().doc(uid).update({ active });
    await adminAuth().updateUser(uid, { disabled: !active });
    if (!active) await adminAuth().revokeRefreshTokens(uid);
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Adds raters from the Raters tab to this study; each gets every sample. */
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

/** Edits a rater's details (name, age, occupation or education, contact, first language). */
export async function updateRaterProfile(uid: string, input: RaterProfile): Promise<Result> {
  try {
    await assertAdmin();
    const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
    if (!user?.username) throw new Error("This reader has no rater login");
    const profile = cleanProfile(input);
    await col.users().doc(uid).update(profile);
    await adminAuth().updateUser(uid, { displayName: profile.displayName });
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** New password for a rater login (shown once). Their saved answers and progress stay. */
export async function resetRaterPassword(uid: string, chosen?: string): Promise<Result<{ username: string; password: string }>> {
  try {
    await assertAdmin();
    const user = (await col.users().doc(uid).get()).data() as UserDoc | undefined;
    if (!user?.username) throw new Error("This reader has no rater login");
    const typed = String(chosen ?? "").trim();
    if (typed && typed.length < 6) throw new Error("A password needs at least 6 characters");
    const password = typed || newPassword();
    await adminAuth().updateUser(uid, { password });
    await adminAuth().revokeRefreshTokens(uid);
    return { ok: true, username: user.username, password };
  } catch (e) {
    return fail(e);
  }
}
