"use client";

import { Check, Copy, ExternalLink, KeyRound, Loader2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usernameFromName } from "@/lib/rater-login";
import { surveyPath, type Study } from "@/lib/types";
import { cn } from "@/lib/utils";
import { loginMessage } from "./copy";
import { addRatersToStudy, createStudyRater } from "./rater-actions";

/** A login to hand to a rater: shown once, right after it is made or reset. */
export interface Credentials {
  name: string;
  username: string;
  password: string;
}

const useOrigin = () => {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
};

async function copyText(text: string, msg: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(msg);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it by hand.");
  }
}

/** Accounts study: the sign-in link, and the button to add raters. */
export function RaterLinkCard({ study, raters, onAdd }: { study: Study; raters: number; onAdd: () => void }) {
  const origin = useOrigin();
  const url = study.publicToken && origin ? `${origin}${surveyPath(study.script, study.publicToken)}` : "";
  return (
    <section className={cn("rounded-xl border p-4", study.open ? "border-primary/30 bg-brand-soft/40" : "bg-card")}>
      <div className="flex flex-wrap items-center gap-2">
        <KeyRound className="size-4 text-primary" />
        <h3 className="font-medium">Rater sign-in</h3>
        <span className="text-sm text-muted-foreground">
          {study.open
            ? "Only raters you add can sign in, with their username and password. Each rates every sample; answers are saved one by one, so they can stop and continue later on any device."
            : "The study is closed, so raters can't sign in right now."}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Input readOnly value={url} aria-label="Sign-in link" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-card font-mono text-sm" />
        <Button variant="outline" onClick={() => copyText(url, "Link copied")} disabled={!url}>
          <Copy /> Copy link
        </Button>
        <Button variant="outline" size="icon" asChild aria-label="Open the link in a new tab">
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink />
          </a>
        </Button>
        <Button onClick={onAdd}>
          <UserPlus /> Add rater
        </Button>
      </div>
      {raters === 0 && <p className="mt-2 text-sm text-muted-foreground">No raters yet. Add one to get their username and password.</p>}
    </section>
  );
}

/** Add a rater: a new login (name, optional username) or one that already exists. */
export function AddRaterDialog(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  study: Study;
  existing: { uid: string; name: string; username: string }[];
  onCreated: (c: Credentials) => void;
  onAdded: () => void;
}) {
  const [tab, setTab] = useState("new");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!props.open) return;
    setTab("new");
    setName("");
    setUsername("");
    setPicked(new Set());
  }, [props.open]);

  async function create() {
    setBusy(true);
    const r = await createStudyRater(props.study.id, { name, username });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    props.onOpenChange(false);
    props.onCreated({ name: name.trim(), username: r.username, password: r.password });
  }

  async function addExisting() {
    setBusy(true);
    const r = await addRatersToStudy(props.study.id, [...picked]);
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(`Added ${r.added} rater${r.added === 1 ? "" : "s"}. They sign in with the login they already have.`);
    props.onOpenChange(false);
    props.onAdded();
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add rater</DialogTitle>
          <DialogDescription>They get every sample in this survey and can rate at their own pace.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="new" className="flex-1">
              New login
            </TabsTrigger>
            <TabsTrigger value="existing" className="flex-1" disabled={!props.existing.length}>
              Existing rater
            </TabsTrigger>
          </TabsList>
          <TabsContent value="new" className="mt-4 space-y-3">
            <div>
              <Label htmlFor="ra-name" className="mb-1.5">
                Name
              </Label>
              <Input id="ra-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </div>
            <div>
              <Label htmlFor="ra-user" className="mb-1.5">
                Username <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="ra-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={name.trim() ? usernameFromName(name) : "made from the name"}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
              />
              <p className="mt-1 text-xs text-muted-foreground">Lower-case letters, digits, dot, dash or underscore. A password is made for you.</p>
            </div>
          </TabsContent>
          <TabsContent value="existing" className="mt-4">
            <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
              {props.existing.map((r) => (
                <label key={r.uid} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/40">
                  <Checkbox
                    checked={picked.has(r.uid)}
                    onCheckedChange={(v) => {
                      const next = new Set(picked);
                      if (v) next.add(r.uid);
                      else next.delete(r.uid);
                      setPicked(next);
                    }}
                  />
                  <span className="flex-1">{r.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{r.username}</span>
                </label>
              ))}
            </div>
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          {tab === "new" ? (
            <Button onClick={create} disabled={busy || !name.trim()}>
              {busy && <Loader2 className="animate-spin" />} Create login
            </Button>
          ) : (
            <Button onClick={addExisting} disabled={busy || !picked.size}>
              {busy && <Loader2 className="animate-spin" />} Add {picked.size || ""} rater{picked.size === 1 ? "" : "s"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a new login once, with a ready-to-send message (link, username, password). */
export function CredentialsDialog({ study, creds, onClose }: { study: Study; creds: Credentials | null; onClose: () => void }) {
  const origin = useOrigin();
  const url = study.publicToken && origin ? `${origin}${surveyPath(study.script, study.publicToken)}` : "";
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [creds]);
  if (!creds) return null;
  const message = loginMessage(study.script, url, creds.username, creds.password);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Login for {creds.name}</DialogTitle>
          <DialogDescription>Send this to the rater now. The password isn&apos;t shown again (you can reset it later).</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 rounded-lg bg-muted/60 p-3 text-sm">
          <span className="text-muted-foreground">Link</span>
          <span className="truncate font-mono text-xs">{url}</span>
          <span className="text-muted-foreground">Username</span>
          <span className="font-mono font-medium">{creds.username}</span>
          <span className="text-muted-foreground">Password</span>
          <span className="font-mono font-medium">{creds.password}</span>
        </div>
        <pre className="max-h-40 overflow-auto rounded-lg border p-3 text-xs whitespace-pre-wrap">{message}</pre>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => copyText(`${creds.username}\n${creds.password}`, "Username and password copied")}
          >
            <Copy /> Copy login only
          </Button>
          <Button
            onClick={async () => {
              await copyText(message, "Message copied");
              setCopied(true);
            }}
          >
            {copied ? <Check /> : <Copy />} Copy message
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
