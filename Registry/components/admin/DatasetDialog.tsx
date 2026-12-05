"use client";

import { Loader2, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createDataset, renameDataset } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DatasetOption } from "@/lib/dataset-types";
import { SCRIPT_LABEL, type Script } from "@/lib/types";

/** Create a dataset from the folder list, or rename one from its own page. */
export function DatasetDialog({ script, dataset }: { script: Script; dataset?: DatasetOption }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(dataset?.name ?? "");
  const [pending, start] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      if (dataset) {
        const result = await renameDataset(dataset.id, name);
        if (!result.ok) return void toast.error(result.error);
        toast.success("Dataset renamed");
        router.refresh();
      } else {
        const result = await createDataset(script, name);
        if (!result.ok) return void toast.error(result.error);
        toast.success("Dataset created");
        router.push(`/admin/dataset/${encodeURIComponent(result.id)}`);
      }
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(value) => {
      if (pending) return;
      if (value) setName(dataset?.name ?? "");
      setOpen(value);
    }}>
      <DialogTrigger asChild>
        <Button variant={dataset ? "outline" : "default"}>
          {dataset ? <Pencil /> : <Plus />} {dataset ? "Rename dataset" : "New dataset"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{dataset ? "Rename dataset" : `New ${SCRIPT_LABEL[script]} dataset`}</DialogTitle>
            <DialogDescription>
              {dataset
                ? "Update the name shown for this dataset and its surveys."
                : "Create a folder for a separate set of scans. You can upload scans after opening it."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="dataset-name">Name</Label>
            <Input id="dataset-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="e.g. School visit, March 2027" disabled={pending} autoFocus />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending && <Loader2 className="animate-spin" />} {dataset ? "Save" : "Create dataset"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
