"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clientAuth } from "@/lib/firebase/client";

// Shown only on an item page (/rate/<assignmentId>). Every submitted rating is already saved, and the rating form keeps
// unsent answers in the browser, so leaving resumes at the same item, answers included, on the same device.
export function SaveExitButton({ publicLink }: { publicLink: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const onItem = /^\/rate\/[^/]+$/.test(path) && !["/rate/intro", "/rate/next", "/rate/done"].includes(path);
  if (!onItem) return null;

  async function leave() {
    setBusy(true);
    if (publicLink) {
      window.location.href = "/rate";
      return;
    }
    await fetch("/api/session", { method: "DELETE" });
    await signOut(clientAuth()).catch(() => {});
    window.location.href = "/login";
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Save &amp; continue later
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save your progress and leave?</DialogTitle>
            <DialogDescription>
              Everything you have submitted so far is saved. Your answers on the paragraph on screen are kept in this browser, so
              come back on this device to keep them. When you come back and log in, you will continue from this paragraph.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Keep rating
            </Button>
            <Button onClick={leave} disabled={busy}>
              Save &amp; exit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
