"use client";

import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientAuth } from "@/lib/firebase/client";
import { raterEmail } from "@/lib/rater-login";
import type { Script } from "@/lib/types";
import { surveyText } from "./i18n";

/** Accounts study: the rater signs in with the username and password the research team gave them. */
export function RaterLogin(props: { token: string; title: string; script: Script; instructions: string; count: number; signedInAs: string | null }) {
  const router = useRouter();
  const t = surveyText(props.script);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const auth = clientAuth();
      // A fresh sign-in every time: the server can only start a session from a recent one.
      await signOut(auth).catch(() => {});
      await signInWithEmailAndPassword(auth, raterEmail(username.trim().toLowerCase()), password.trim());
      const res = await fetch("/api/rater-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken: await auth.currentUser!.getIdToken(true), token: props.token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error === "closed" ? t.closedTitle : (body.error ?? t.loginFailed));
      router.push(body.next as string);
    } catch (err) {
      const wrong = err instanceof FirebaseError && err.code !== "auth/network-request-failed" && err.code !== "auth/too-many-requests";
      setError(wrong ? t.loginFailed : err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">{t.greeting}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{props.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.loginIntro(props.count)}</p>
        {props.instructions && <p className="mt-3 rounded-lg bg-muted/60 p-3 text-sm whitespace-pre-line">{props.instructions}</p>}
      </div>

      {props.signedInAs && (
        <p className="rounded-lg border p-3 text-xs text-muted-foreground">
          Signed in as <b>{props.signedInAs}</b>, who isn&apos;t a rater in this survey. Signing in below switches to the rater&apos;s account.
        </p>
      )}

      <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
        <div>
          <Label htmlFor="rl-user" className="mb-1.5">
            {t.username}
          </Label>
          <Input
            id="rl-user"
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="rl-pass" className="mb-1.5">
            {t.password}
          </Label>
          <div className="relative">
            <Input
              id="rl-pass"
              type={show ? "text" : "password"}
              required
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="pr-20"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {show ? t.hide : t.show}
            </button>
          </div>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={busy || !username.trim() || !password.trim()}>
          {busy && <Loader2 className="animate-spin" />} {t.signIn}
        </Button>
      </form>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">{t.loginNote}</p>
    </div>
  );
}
