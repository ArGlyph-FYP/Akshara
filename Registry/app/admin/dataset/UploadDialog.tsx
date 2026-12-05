"use client";

import { CheckCircle2, CloudUpload, Loader2, TriangleAlert, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sampleLabel } from "@/lib/codes";
import { ACCEPTED_TYPES } from "@/lib/filenames";
import { checkFinalImage, FINAL_DPI, FINAL_FRAME, parseFinalName, readDpi, type FinalName } from "@/lib/final-image";
import { SCRIPT_LABEL, SCRIPT_PREFIX, type Script } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ScanMeta } from "./upload-actions";
import { sendScan } from "./upload-client";

export type Known = Record<string, { consent: boolean; withdrawn: boolean }>;

interface Row {
  key: string;
  file: File;
  /** From the file name; null when the name isn't SIN_001-1.png style. */
  name: FinalName | null;
  width: number;
  height: number;
  dpi: number | null;
  /** Problems with the file itself (type, name, dpi, size). */
  fileProblems: string[];
  state: "ready" | "uploading" | "done" | "error";
  message?: string;
}

/** A ~480 px wide JPEG preview made in the browser, so the dataset grid loads fast. */
async function makeThumb(bmp: ImageBitmap): Promise<Blob | null> {
  const w = Math.min(480, bmp.width);
  const h = Math.round((bmp.height * w) / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8));
}

export function UploadDialog({
  known,
  script,
  dataset,
}: {
  known: Known;
  /** Kept so the dataset page can pass what it has; the dialog only checks files. */
  scanned?: string[];
  script: Script;
  /** Uploads go into this dataset. */
  dataset: { id: string; name: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [register, setRegister] = useState(false);
  const [replace, setReplace] = useState(false);
  const [phase, setPhase] = useState<"main" | "pilot">("main");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  /** Reads name, dpi and size; nothing is cut or changed. */
  async function inspect(file: File): Promise<Row> {
    const key = `${file.name}-${file.size}-${file.lastModified}`;
    const name = parseFinalName(file.name);
    const fileProblems: string[] = [];
    let width = 0;
    let height = 0;
    let dpi: number | null = null;
    if (!ACCEPTED_TYPES[file.type]) fileProblems.push("Not a PNG/JPEG");
    else {
      try {
        dpi = readDpi(new Uint8Array(await file.slice(0, 65536).arrayBuffer()));
        const bmp = await createImageBitmap(file);
        width = bmp.width;
        height = bmp.height;
        bmp.close();
        fileProblems.push(...checkFinalImage({ width, height, dpi }));
      } catch {
        fileProblems.push("Could not read the image");
      }
    }
    if (!name) fileProblems.unshift("Name it like SIN_001-1.png (writer, then paragraph 1 or 2)");
    else if (name.script !== script) fileProblems.unshift(`${name.code} is not a ${SCRIPT_LABEL[script]} code`);
    return { key, file, name, width, height, dpi, fileProblems, state: "ready" };
  }

  async function addFiles(list: FileList | File[]) {
    setReading(true);
    try {
      const have = new Set(rows.map((r) => r.key));
      const added: Row[] = [];
      for (const file of Array.from(list)) {
        if (have.has(`${file.name}-${file.size}-${file.lastModified}`)) continue;
        added.push(await inspect(file));
        setRows((prev) => [...prev, added[added.length - 1]]);
      }
    } finally {
      setReading(false);
    }
  }

  const update = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function problems(r: Row): string[] {
    const out = [...r.fileProblems];
    if (!r.name) return out;
    const k = known[r.name.code];
    if (!k) {
      if (!register) out.push("New writer: tick 'register new codes'");
    } else if (k.withdrawn) out.push("Writer withdrew");
    else if (!k.consent) out.push("Consent not recorded");
    const twice = rows.filter((o) => o.name?.code === r.name!.code && o.name.part === r.name!.part).length > 1;
    if (twice) out.push("Same writer + paragraph twice");
    return out;
  }

  const pending = rows.filter((r) => r.state === "ready" || r.state === "error");
  const ready = pending.filter((r) => problems(r).length === 0);
  const done = rows.filter((r) => r.state === "done").length;

  async function uploadOne(r: Row) {
    const bmp = await createImageBitmap(r.file);
    const thumb = await makeThumb(bmp);
    bmp.close();
    const meta: ScanMeta = {
      code: r.name!.code,
      pageNo: 1,
      part: r.name!.part,
      contentType: r.file.type,
      size: r.file.size,
      width: r.width,
      height: r.height,
      register,
      replace,
      phase,
      datasetId: dataset.id,
      final: { dpi: r.dpi },
    };
    return sendScan(meta, r.file, thumb);
  }

  async function uploadAll() {
    setBusy(true);
    let ok = 0;
    for (const r of ready) {
      update(r.key, { state: "uploading", message: undefined });
      try {
        const res = await uploadOne(r);
        if (res?.error) update(r.key, { state: "error", message: res.error });
        else {
          ok++;
          update(r.key, { state: "done" });
        }
      } catch (e) {
        update(r.key, { state: "error", message: e instanceof Error ? e.message : String(e) });
      }
    }
    setBusy(false);
    if (ok) toast.success(`${ok} image${ok === 1 ? "" : "s"} uploaded`);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        setOpen(o);
        if (!o) setRows((p) => p.filter((r) => r.state !== "done"));
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Upload /> Upload images
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[94vh] gap-4 overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Upload final images to <span className="text-primary">{dataset.name}</span>
          </DialogTitle>
          <DialogDescription>
            Paragraph images that are already cut and cleaned. Name each file like{" "}
            <code className="rounded bg-muted px-1">{SCRIPT_PREFIX[script] === "SI" ? "SIN_001-1.png" : `${SCRIPT_PREFIX[script]}-001-1.png`}</code> (writer, then
            paragraph 1 or 2). Nothing is cut or changed here, each file is only checked: {FINAL_DPI} dpi, {FINAL_FRAME.width}×{FINAL_FRAME.height} px, PNG or JPEG.
          </DialogDescription>
        </DialogHeader>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void addFiles(e.dataTransfer.files);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-sm transition",
            dragging ? "border-primary bg-brand-soft" : "hover:border-primary/40 hover:bg-muted/40",
          )}
        >
          <CloudUpload className="size-7 text-muted-foreground" />
          <span className="font-medium">{reading ? "Checking files…" : "Drop images here, or click to choose"}</span>
          <span className="text-xs text-muted-foreground">You can select many files at once</span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
              <label className="flex items-center gap-2">
                <Checkbox checked={register} disabled={busy} onCheckedChange={(v) => setRegister(!!v)} />
                Register new codes: I confirm their consent forms were received
              </label>
              {register && (
                <div className="flex items-center gap-2">
                  <Label className="text-muted-foreground">as</Label>
                  <Select value={phase} disabled={busy} onValueChange={(v) => setPhase(v as "main" | "pilot")}>
                    <SelectTrigger size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="main">Main phase</SelectItem>
                      <SelectItem value="pilot">Pilot phase</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <label className="flex items-center gap-2">
                <Checkbox checked={replace} disabled={busy} onCheckedChange={(v) => setReplace(!!v)} />
                Replace images already uploaded (if not yet rated)
              </label>
            </div>

            <div className="-mx-1 max-h-[42vh] overflow-y-auto px-1">
              <div className="divide-y rounded-lg border">
                {rows.map((r) => {
                  const p = r.state === "ready" ? problems(r) : [];
                  return (
                    <div key={r.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium" title={r.file.name}>
                          {r.name ? sampleLabel({ code: r.name.code, pageNo: 1, part: r.name.part }) : r.file.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {r.file.name} · {r.width ? `${r.width}×${r.height} px` : "size unknown"} · {r.dpi ? `${r.dpi} dpi` : "no dpi"} ·{" "}
                          {(r.file.size / 1024 / 1024).toFixed(1)} MB
                        </span>
                      </span>
                      <span className="w-64 text-right text-xs">
                        {r.state === "done" && (
                          <span className="inline-flex items-center gap-1 text-success">
                            <CheckCircle2 className="size-3.5" /> Uploaded
                          </span>
                        )}
                        {r.state === "uploading" && (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" /> Uploading
                          </span>
                        )}
                        {r.state === "error" && <span className="text-destructive">{r.message}</span>}
                        {r.state === "ready" &&
                          (p.length ? (
                            <span className="inline-flex items-start gap-1 text-left text-foreground">
                              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {p.join("; ")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-success">
                              <CheckCircle2 className="size-3.5" /> Passed
                            </span>
                          ))}
                      </span>
                      {r.state !== "uploading" && (
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={busy}
                          aria-label="Remove"
                          onClick={() => setRows((prev) => prev.filter((o) => o.key !== r.key))}
                        >
                          <X />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {rows.length > 0 && `${done} uploaded · ${ready.length} passed · ${pending.length - ready.length} need attention`}
          </span>
          <Button onClick={uploadAll} disabled={busy || reading || ready.length === 0}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />}
            {busy ? "Uploading…" : `Upload ${ready.length || ""}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
