"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { run, str, num, type ActionResult } from "@/lib/action";
import { assertAdmin } from "@/lib/auth";
import { counterKey, formatCode, newWriterId, normaliseCode } from "@/lib/codes";
import { col, db, getDataset, getParticipant, listStudies, participantRef, writerSampleDocs } from "@/lib/data";
import { adminBucket } from "@/lib/firebase/admin";
import type { Participant, Phase, Script } from "@/lib/types";

function phaseOf(v: string): Phase {
  if (v !== "pilot" && v !== "main") throw new Error("Choose a phase");
  return v;
}

/** The dataset a writer action is about. Writers belong to one dataset, so every action names it. */
async function datasetFrom(fd: FormData) {
  const dataset = await getDataset(str(fd, "datasetId"));
  if (!dataset) throw new Error("Dataset not found");
  return dataset;
}

/** The writer an action is about: dataset plus code. */
async function writerFrom(fd: FormData) {
  const dataset = await datasetFrom(fd);
  return { script: dataset.script, datasetId: dataset.id, code: str(fd, "code") };
}

function newParticipant(code: string, script: Script, datasetId: string, phase: Phase, consentBy: string | null): Participant {
  const now = Date.now();
  return {
    code,
    script,
    datasetId,
    phase,
    consentReceivedAt: consentBy ? now : null,
    consentVerifiedBy: consentBy,
    status: "active",
    withdrawnAt: null,
    writerId: newWriterId(),
    notes: "",
    createdAt: now,
  };
}

export async function issueCodes(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, id: datasetId } = await datasetFrom(fd);
    const phase = phaseOf(str(fd, "phase"));
    const count = num(fd, "count");
    if (count < 1 || count > 200) throw new Error("Issue between 1 and 200 codes at a time");

    const issued = await db().runTransaction(async (tx) => {
      const counterRef = col.counters().doc(counterKey(script, datasetId));
      let next = ((await tx.get(counterRef)).data()?.nextNumber as number | undefined) ?? 1;
      const codes: string[] = [];
      while (codes.length < count) {
        const code = formatCode(script, next++);
        if (!(await tx.get(participantRef(script, datasetId, code))).exists) codes.push(code);
      }
      for (const code of codes) tx.set(participantRef(script, datasetId, code), newParticipant(code, script, datasetId, phase, null));
      tx.set(counterRef, { nextNumber: next }, { merge: true });
      return codes;
    });
    revalidatePath("/admin", "layout");
    return `Issued ${issued[0]} – ${issued[issued.length - 1]}`;
  });
}

export async function registerCode(_: ActionResult, fd: FormData) {
  return run(async () => {
    const s = await assertAdmin();
    const dataset = await datasetFrom(fd);
    const parsed = normaliseCode(str(fd, "code"));
    if (!parsed) throw new Error("Codes look like SI-001 or TA-014");
    if (parsed.script !== dataset.script) throw new Error(`${parsed.code} is not a ${dataset.name} code`);
    const phase = phaseOf(str(fd, "phase"));
    const consent = fd.get("consent") === "on";
    await db().runTransaction(async (tx) => {
      const ref = participantRef(parsed.script, dataset.id, parsed.code);
      if ((await tx.get(ref)).exists) throw new Error(`${parsed.code} already exists in ${dataset.name}`);
      const counterRef = col.counters().doc(counterKey(parsed.script, dataset.id));
      const next = ((await tx.get(counterRef)).data()?.nextNumber as number | undefined) ?? 1;
      tx.set(ref, newParticipant(parsed.code, parsed.script, dataset.id, phase, consent ? s.user.email : null));
      if (parsed.number >= next) tx.set(counterRef, { nextNumber: parsed.number + 1 }, { merge: true });
    });
    revalidatePath("/admin", "layout");
    return `Registered ${parsed.code}`;
  });
}

export async function setConsent(_: ActionResult, fd: FormData) {
  return run(async () => {
    const s = await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    const received = str(fd, "received") === "1";
    await participantRef(script, datasetId, code).update({
      consentReceivedAt: received ? Date.now() : null,
      consentVerifiedBy: received ? s.user.email : null,
    });
    revalidatePath("/admin", "layout");
  });
}

export async function setPhase(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    const phase = phaseOf(str(fd, "phase"));
    const batch = db().batch();
    batch.update(participantRef(script, datasetId, code), { phase });
    (await writerSampleDocs(script, datasetId, code)).forEach((d) => batch.update(d.ref, { phase }));
    await batch.commit();
    revalidatePath("/admin", "layout");
  });
}

export async function saveNotes(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    await participantRef(script, datasetId, code).update({ notes: str(fd, "notes").slice(0, 500) });
    revalidatePath("/admin", "layout");
    return "Saved";
  });
}

/** Withdrawal: exclude samples and drop their pending rating work. Files stay until purged. */
export async function withdraw(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    const samples = await writerSampleDocs(script, datasetId, code);
    const batch = db().batch();
    batch.update(participantRef(script, datasetId, code), { status: "withdrawn", withdrawnAt: Date.now() });
    for (const s of samples) {
      batch.update(s.ref, { status: "excluded" });
      const pending = await col.assignments().where("sampleId", "==", s.id).where("status", "==", "pending").get();
      pending.docs.forEach((a) => batch.delete(a.ref));
    }
    await batch.commit();
    revalidatePath("/admin", "layout");
    return `${code} withdrawn. Their samples are excluded from rating and exports.`;
  });
}

export async function reinstate(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    const p = await getParticipant(script, datasetId, code);
    if (!p) throw new Error("Not found");
    const samples = await writerSampleDocs(script, datasetId, code);
    const batch = db().batch();
    batch.update(participantRef(script, datasetId, code), { status: "active", withdrawnAt: null });
    samples.filter((d) => d.data().imagePath).forEach((d) => batch.update(d.ref, { status: "uploaded" }));
    await batch.commit();
    revalidatePath("/admin", "layout");
  });
}

/** Permanently deletes a withdrawn participant's scans, ratings and survey responses. */
export async function purge(_: ActionResult, fd: FormData) {
  return run(async () => {
    await assertAdmin();
    const { script, datasetId, code } = await writerFrom(fd);
    const p = await getParticipant(script, datasetId, code);
    if (p?.status !== "withdrawn") throw new Error("Withdraw the participant first");
    const samples = await writerSampleDocs(script, datasetId, code);
    const studies = await listStudies();
    const bucket = adminBucket();
    for (const s of samples) {
      for (const key of ["imagePath", "thumbPath", "sourcePath"]) {
        const path = s.data()[key] as string | null | undefined;
        if (path) await bucket.file(path).delete({ ignoreNotFound: true });
      }
      const batch = db().batch();
      (await col.ratings().where("sampleId", "==", s.id).get()).docs.forEach((d) => batch.delete(d.ref));
      (await col.assignments().where("sampleId", "==", s.id).get()).docs.forEach((d) => batch.delete(d.ref));
      for (const st of studies) {
        if (st.sampleIds.includes(s.id)) batch.update(col.studies().doc(st.id), { sampleIds: FieldValue.arrayRemove(s.id) });
      }
      batch.delete(s.ref);
      await batch.commit();
    }
    await participantRef(script, datasetId, code).update({ notes: `Data purged ${new Date().toISOString().slice(0, 10)}` });
    revalidatePath("/admin", "layout");
    return `Deleted ${samples.length} scan(s) and all their ratings for ${code}.`;
  });
}
