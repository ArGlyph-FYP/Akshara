"use client";

import { KeyRound, MoreHorizontal, Pencil, Power, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/admin/Confirm";
import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { STUDY_PATH, type Script } from "@/lib/types";
import { resetRaterPassword, setRaterActive } from "../_study/rater-actions";
import { CredentialsDialog, EditRaterDialog, NewRaterDialog, type Credentials } from "./RaterDialogs";

export interface RaterRow {
  uid: string;
  name: string;
  username: string;
  alias: string;
  active: boolean;
  age: number | null;
  occupation: string | null;
  contact: string;
  nativeReader: boolean | null;
  createdAt: number;
  studies: { id: string; title: string; script: Script; done: number; total: number }[];
}

/** The Raters tab: make logins, edit details, reset passwords, turn logins off. */
export function RatersView({ rows, script, scriptLabel }: { rows: RaterRow[]; script: Script; scriptLabel: string }) {
  const router = useRouter();
  const [confirmDialog, ask] = useConfirm();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [creds, setCreds] = useState<Credentials | null>(null);
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => `${r.name} ${r.username} ${r.occupation ?? ""} ${r.contact}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <PageHeader
        title="Raters"
        description="Logins for raters (username + password). Add details here, then add a rater to a survey from the survey's page; they rate every sample at their own pace."
      >
        <Button onClick={() => setAdding(true)}>
          <UserPlus /> New rater
        </Button>
      </PageHeader>

      {rows.length === 0 ? (
        <EmptyState icon={<Users className="size-5" />} title="No raters yet">
          <p>Make a login for each person who will rate. You choose which surveys they rate afterwards.</p>
          <div className="mt-4">
            <Button onClick={() => setAdding(true)}>
              <UserPlus /> New rater
            </Button>
          </div>
        </EmptyState>
      ) : (
        <>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, username, occupation…" className="mb-3 max-w-sm" aria-label="Search raters" />
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Rater</th>
                  <th className="px-4 py-2 font-medium">Details</th>
                  <th className="px-4 py-2 font-medium">Surveys</th>
                  <th className="w-10 px-2 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((r) => (
                  <tr key={r.uid} className={r.active ? "" : "opacity-60"}>
                    <td className="px-4 py-2.5 align-top">
                      <div className="flex items-center gap-2 font-medium">
                        {r.name}
                        {!r.active && <Badge variant="outline">Turned off</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.alias} · <span className="font-mono">{r.username}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-top text-xs text-muted-foreground">
                      {[r.age ? `${r.age} y` : null, r.occupation, r.contact, r.nativeReader === true ? "First language" : r.nativeReader === false ? "Not first language" : null]
                        .filter(Boolean)
                        .join(" · ") || "–"}
                    </td>
                    <td className="px-4 py-2.5 align-top">
                      {r.studies.length === 0 ? (
                        <span className="text-xs text-muted-foreground">Not in a survey yet</span>
                      ) : (
                        <div className="space-y-1.5">
                          {r.studies.map((st) => (
                            <div key={st.id} className="flex items-center gap-2">
                              <Link href={`${STUDY_PATH.rubric}/${st.id}`} className="min-w-0 max-w-56 truncate text-xs hover:underline">
                                {st.title}
                              </Link>
                              <Progress value={st.total ? (100 * st.done) / st.total : 0} className="w-16" aria-label={`${st.done} of ${st.total}`} />
                              <span className="text-xs tabular-nums text-muted-foreground">
                                {st.done}/{st.total}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5 align-top">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing(r.uid)}>
                            <Pencil /> Edit details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              ask({
                                title: `New password for ${r.name}?`,
                                description: "Their old password stops working. Their answers and progress are kept.",
                                confirmLabel: "Make new password",
                                onConfirm: async () => {
                                  const res = await resetRaterPassword(r.uid);
                                  if (!res.ok) return void toast.error(res.error);
                                  setCreds({ name: r.name, username: res.username, password: res.password });
                                },
                              })
                            }
                          >
                            <KeyRound /> New password
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant={r.active ? "destructive" : "default"}
                            onSelect={() =>
                              ask({
                                title: r.active ? `Turn off ${r.name}'s login?` : `Turn ${r.name}'s login back on?`,
                                description: r.active ? "They can't sign in until you turn it back on. Their answers stay." : "They can sign in again with their password.",
                                confirmLabel: r.active ? "Turn off" : "Turn on",
                                destructive: r.active,
                                onConfirm: async () => {
                                  const res = await setRaterActive(r.uid, !r.active);
                                  if (!res.ok) return void toast.error(res.error);
                                  toast.success(r.active ? "Login turned off" : "Login turned on");
                                  router.refresh();
                                },
                              })
                            }
                          >
                            <Power /> {r.active ? "Turn off login" : "Turn on login"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No rater matches “{q}”.</p>}
        </>
      )}

      <NewRaterDialog
        open={adding}
        onOpenChange={setAdding}
        onCreated={(c) => {
          setCreds(c);
          router.refresh();
        }}
      />
      <EditRaterDialog rater={rows.find((r) => r.uid === editing) ?? null} onClose={() => setEditing(null)} onSaved={() => router.refresh()} />
      <CredentialsDialog script={script} creds={creds} onClose={() => setCreds(null)} />
      {confirmDialog}
      <span className="sr-only">{scriptLabel}</span>
    </div>
  );
}
