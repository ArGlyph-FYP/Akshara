"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clientAuth } from "@/lib/firebase/client";
import { SAVE_EXIT_EN, type SaveExitText } from "@/lib/save-exit";

/**
 * The wording of the button, in the language the rating form is shown in. The button sits in the page header (the
 * layout), so the form, which knows its language, passes the wording up through this context.
 */
const TextCtx = createContext<{ text: SaveExitText; set: (t: SaveExitText | null) => void }>({ text: SAVE_EXIT_EN, set: () => {} });

export function SaveExitTextProvider({ children }: { children: React.ReactNode }) {
  const [text, setText] = useState<SaveExitText | null>(null);
  return <TextCtx.Provider value={{ text: text ?? SAVE_EXIT_EN, set: setText }}>{children}</TextCtx.Provider>;
}

/** Called by the rating form with its current wording; back to English when the form goes away. */
export function useSaveExitText(text: SaveExitText) {
  const { set } = useContext(TextCtx);
  useEffect(() => {
    set(text);
    return () => set(null);
  }, [set, text]);
}

// Shown only on an item page (/rate/<assignmentId>). Every submitted rating is already saved, and the rating form keeps
// unsent answers in the browser, so leaving resumes at the same item, answers included, on the same device.
export function SaveExitButton({ publicLink }: { publicLink: boolean }) {
  const path = usePathname();
  const { text: t } = useContext(TextCtx);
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
      {/* Wraps onto two lines on a phone, so the header keeps its other buttons on screen. */}
      <Button size="sm" className="h-auto min-h-8 shrink py-1 leading-tight whitespace-normal" onClick={() => setOpen(true)}>
        {t.button}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.title}</DialogTitle>
            <DialogDescription>{publicLink ? t.bodyLink : t.bodyAccount}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              {t.keep}
            </Button>
            <Button onClick={leave} disabled={busy}>
              {t.exit}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
