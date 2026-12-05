"use client";

import { Check, Copy, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { usernameFromName } from "@/lib/rater-login";
import type { Script } from "@/lib/types";
import { loginMessage } from "../_study/copy";
import { createRater, updateRaterProfile } from "../_study/rater-actions";

/** A login to hand to a rater: shown once, right after it is made or reset. */
export interface Credentials {
  name: string;
  username: string;
  password: string;
}

export async function copyText(text: string, msg: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(msg);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it by hand.");
  }
}

/** The details recorded for a rater. Strings so the inputs stay simple; empty means not given. */
export interface ProfileForm {
  name: string;
  age: string;
  occupation: string;
  contact: string;
  nativeReader: "yes" | "no" | "";
}
export const emptyProfile: ProfileForm = { name: "", age: "", occupation: "", contact: "", nativeReader: "" };

export const profileInput = (f: ProfileForm) => ({
  name: f.name,
  age: f.age.trim() ? Number(f.age) : null,
  occupation: f.occupation,
  contact: f.contact,
  nativeReader: f.nativeReader ? f.nativeReader === "yes" : null,
});

/** Age, occupation or education, contact and first language fields (the name field is added by the caller). */
function ProfileFields({ value, onChange }: { value: ProfileForm; onChange: (v: ProfileForm) => void }) {
  const set = (k: keyof ProfileForm, v: string) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[100px_1fr]">
        <div>
          <Label htmlFor="rp-age" className="mb-1.5">
            Age
          </Label>
          <Input id="rp-age" type="number" inputMode="numeric" min={10} max={100} value={value.age} onChange={(e) => set("age", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="rp-occ" className="mb-1.5">
            Occupation / education
          </Label>
          <Input id="rp-occ" value={value.occupation} onChange={(e) => set("occupation", e.target.value)} placeholder="e.g. teacher, undergraduate, A/L" />
        </div>
      </div>
      <div>
        <Label htmlFor="rp-contact" className="mb-1.5">
          Phone or email
        </Label>
        <Input id="rp-contact" value={value.contact} onChange={(e) => set("contact", e.target.value)} autoComplete="off" />
      </div>
      <div>
        <Label className="mb-1.5">Is the study language their first language?</Label>
        <RadioGroup value={value.nativeReader} onValueChange={(v) => set("nativeReader", v)} className="flex h-8 gap-6">
          <label className="flex items-center gap-1.5 text-sm">
            <RadioGroupItem value="yes" /> Yes
          </label>
          <label className="flex items-center gap-1.5 text-sm">
            <RadioGroupItem value="no" /> No
          </label>
        </RadioGroup>
      </div>
    </>
  );
}

/** Edit a rater's recorded details. */
export function EditRaterDialog(props: {
  rater: { uid: string; name: string; age: number | null; occupation: string | null; contact: string; nativeReader: boolean | null } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { rater } = props;
  const [form, setForm] = useState<ProfileForm>(emptyProfile);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!rater) return;
    setForm({
      name: rater.name,
      age: rater.age ? String(rater.age) : "",
      occupation: rater.occupation ?? "",
      contact: rater.contact,
      nativeReader: rater.nativeReader === true ? "yes" : rater.nativeReader === false ? "no" : "",
    });
  }, [rater]);
  if (!rater) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Details for {rater.name}</DialogTitle>
          <DialogDescription>Kept with their ratings for the study write-up. Not shown to other raters.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="er-name" className="mb-1.5">
              Name
            </Label>
            <Input id="er-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <ProfileFields value={form} onChange={setForm} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            disabled={busy || !form.name.trim()}
            onClick={async () => {
              setBusy(true);
              const r = await updateRaterProfile(rater.uid, profileInput(form));
              setBusy(false);
              if (!r.ok) return void toast.error(r.error);
              toast.success("Saved");
              props.onSaved();
              props.onClose();
            }}
          >
            {busy && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Make a new rater login: name, optional username and password, and their details. */
export function NewRaterDialog(props: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (c: Credentials) => void }) {
  const [form, setForm] = useState<ProfileForm>(emptyProfile);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!props.open) return;
    setForm(emptyProfile);
    setUsername("");
    setPassword("");
  }, [props.open]);

  async function create() {
    setBusy(true);
    const r = await createRater({ ...profileInput(form), username, password });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    props.onOpenChange(false);
    props.onCreated({ name: form.name.trim(), username: r.username, password: r.password });
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New rater</DialogTitle>
          <DialogDescription>Makes a login. You add the rater to a survey afterwards, from the survey&apos;s page.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label htmlFor="nr-name" className="mb-1.5">
              Name
            </Label>
            <Input id="nr-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="off" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="nr-user" className="mb-1.5">
                Username <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="nr-user"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={form.name.trim() ? usernameFromName(form.name) : "made from the name"}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
            <div>
              <Label htmlFor="nr-pass" className="mb-1.5">
                Password <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="nr-pass"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="made for you"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
              />
            </div>
          </div>
          <p className="-mt-1 text-xs text-muted-foreground">
            Username: lower-case letters, digits, dot, dash or underscore. Password: at least 6 characters; shown to you once.
          </p>
          <ProfileFields value={form} onChange={setForm} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={create} disabled={busy || !form.name.trim()}>
            {busy && <Loader2 className="animate-spin" />} Create login
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a new login once, with a ready-to-send message (link, username, password). */
export function CredentialsDialog({ script, creds, onClose }: { script: Script; creds: Credentials | null; onClose: () => void }) {
  // Raters sign in on the sign-in page (or on each survey's link).
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = origin ? `${origin}/login` : "";
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [creds]);
  if (!creds) return null;
  const message = loginMessage(script, url, creds.username, creds.password);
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
