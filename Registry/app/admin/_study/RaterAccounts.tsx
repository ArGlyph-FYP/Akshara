"use client";

import { Copy, ExternalLink, KeyRound, Loader2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { surveyPath, type Study } from "@/lib/types";
import { cn } from "@/lib/utils";
import { copyText } from "../raters/RaterDialogs";
import { addRatersToStudy } from "./rater-actions";

const useOrigin = () => {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
};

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
            ? "Only raters you add here can sign in, with the username and password you gave them (make logins in the Raters tab). Each rates every sample; answers are saved one by one, so they can stop and continue later on any device."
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
          <UserPlus /> Add raters
        </Button>
      </div>
      {raters === 0 && <p className="mt-2 text-sm text-muted-foreground">No raters in this survey yet. Pick from the raters you have made.</p>}
    </section>
  );
}

/** Pick raters (made in the Raters tab) to add to this survey; each gets every sample. */
export function AddRaterDialog(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  study: Study;
  existing: { uid: string; name: string; username: string }[];
  onAdded: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (props.open) setPicked(new Set());
  }, [props.open]);

  async function add() {
    setBusy(true);
    const r = await addRatersToStudy(props.study.id, [...picked]);
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(`Added ${r.added} rater${r.added === 1 ? "" : "s"}.`);
    props.onOpenChange(false);
    props.onAdded();
  }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add raters to this survey</DialogTitle>
          <DialogDescription>They get every sample here and can rate at their own pace.</DialogDescription>
        </DialogHeader>
        {props.existing.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            No other raters to add. Make logins in the{" "}
            <Link href="/admin/raters" className="font-medium text-primary underline-offset-4 hover:underline">
              Raters
            </Link>{" "}
            tab first.
          </p>
        ) : (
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
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={add} disabled={busy || !picked.size}>
            {busy && <Loader2 className="animate-spin" />} Add {picked.size || ""} rater{picked.size === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
