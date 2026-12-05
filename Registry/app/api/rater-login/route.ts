import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";
import { col, getStudyByPublicToken } from "@/lib/data";
import { adminAuth } from "@/lib/firebase/admin";
import { assignAllSamples, isStudyRater, raterLoginOpen } from "@/lib/public";
import type { UserDoc } from "@/lib/types";
import { surveyText } from "@/app/_survey/i18n";

/**
 * Sign-in on an accounts study's link. The browser signs in with the rater's username and password (Firebase email +
 * password underneath) and posts its ID token; we check they were added to this study, hand out any samples they
 * don't have yet, and start a session. Their progress lives on the server, so they continue where they stopped.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { idToken?: string; token?: string };
  const study = await getStudyByPublicToken(String(body.token ?? ""));
  if (!raterLoginOpen(study)) return NextResponse.json({ error: "closed" }, { status: 404 });
  const t = surveyText(study.script);

  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(String(body.idToken ?? ""));
  } catch {
    return NextResponse.json({ error: t.loginFailed }, { status: 401 });
  }
  const user = (await col.users().doc(decoded.uid).get()).data() as UserDoc | undefined;
  if (!user || !user.active) return NextResponse.json({ error: t.loginFailed }, { status: 403 });
  if (!isStudyRater(study, decoded.uid)) return NextResponse.json({ error: t.notAssigned }, { status: 403 });
  if (!user.scripts.includes(study.script)) await col.users().doc(decoded.uid).update({ scripts: [...user.scripts, study.script] });

  await assignAllSamples(study, decoded.uid);

  const expiresIn = SESSION_DAYS * 24 * 60 * 60 * 1000;
  const cookie = await adminAuth().createSessionCookie(String(body.idToken), { expiresIn });
  // Main study: first-time raters choose a short tour or skip straight to rating.
  const next = study.type === "rubric" && !user.training ? `/rate/intro?study=${study.id}` : `/rate/next?study=${study.id}`;
  const res = NextResponse.json({ ok: true, next });
  res.cookies.set(SESSION_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: expiresIn / 1000,
  });
  return res;
}
