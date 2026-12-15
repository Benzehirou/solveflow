"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2, UserPlus, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Dialog, Tabs, useAction } from "@/components/ui/client";
import { updateProject, deleteProject, addProjectMember, updateProjectMemberRole, removeProjectMember } from "@/server/actions/projects";
import { relTime } from "@/lib/utils";
import type { WorkspaceData, Access } from "./types";

export function ProjectSettings({ open, onClose, data, access, userId }: { open: boolean; onClose: () => void; data: WorkspaceData; access: Access; userId: string }) {
  const [tab, setTab] = React.useState("details");
  const { exec, pending } = useAction();
  const router = useRouter();
  const p = data.project;
  const [f, setF] = React.useState({ name: p.name, description: p.description, priority: p.priority, status: p.status, start_date: p.start_date ?? "", target_date: p.target_date ?? "", budget: p.budget ?? "" });
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<"member" | "manager" | "viewer">("member");
  const manage = access === "manage";
  const name = (id: string) => data.people.find((x) => x.id === id)?.name ?? "Someone";
  return (
    <Dialog open={open} onClose={onClose} title="Project & team" description={`${p.code} · created ${relTime(p.created_at)}`} wide>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "details", label: "Details" }, { id: "team", label: "Team", count: data.members.length + 1 }, { id: "history", label: "History" }]} className="mb-5" />
      {tab === "details" ? (
        <div className="space-y-4">
          <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} disabled={!manage} /></Field>
          <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} disabled={!manage} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Priority"><Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} disabled={!manage}>{["low", "medium", "high", "critical"].map((x) => <option key={x}>{x}</option>)}</Select></Field>
            <Field label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} disabled={!manage}>{["draft", "active", "pending_approval", "completed", "archived"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}</Select></Field>
            <Field label="Budget"><Input type="number" min={0} value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} disabled={!manage} /></Field>
            <Field label="Start"><Input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} disabled={!manage} /></Field>
            <Field label="Target"><Input type="date" value={f.target_date} onChange={(e) => setF({ ...f, target_date: e.target.value })} disabled={!manage} /></Field>
          </div>
          {manage ? (
            <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
              <div className="flex gap-2">
                <Button variant="ghost" className="text-danger" onClick={() => { if (confirm("Delete this project and all its data and files? This cannot be undone.")) exec(() => deleteProject(p.id)); }}><Trash2 />Delete</Button>
                {p.status !== "archived" ? <Button variant="ghost" onClick={() => exec(() => updateProject(p.id, { status: "archived" }), { success: "Project archived" })}><Archive />Archive</Button> : null}
              </div>
              <Button loading={pending} onClick={() => exec(() => updateProject(p.id, { ...f, start_date: f.start_date || null, target_date: f.target_date || null, budget: f.budget === "" ? null : Number(f.budget) }), { success: "Project updated", onSuccess: () => router.refresh() })}>Save changes</Button>
            </div>
          ) : <p className="text-[13px] text-ink-3">Only project managers can edit project details.</p>}
        </div>
      ) : null}
      {tab === "team" ? (
        <div className="space-y-4">
          <ul className="divide-y divide-line rounded-xl border border-line">
            <li className="flex items-center gap-3 px-4 py-3"><Avatar name={name(p.owner_id)} /><span className="flex-1 text-sm"><b className="font-medium">{name(p.owner_id)}</b><span className="block text-xs text-ink-3">Owner</span></span></li>
            {data.members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={m.profiles?.full_name || m.profiles?.email || "?"} />
                <span className="min-w-0 flex-1 text-sm"><b className="font-medium">{m.profiles?.full_name || m.profiles?.email}</b><span className="block truncate text-xs text-ink-3">{m.profiles?.email}</span></span>
                {manage ? <>
                  <Select className="h-8 w-36" value={m.role} onChange={(e) => exec(() => updateProjectMemberRole(p.id, m.user_id, e.target.value as "member"), { success: "Role updated" })} aria-label="Role"><option value="manager">Project manager</option><option value="member">Member</option><option value="viewer">Viewer</option></Select>
                  {m.user_id !== userId ? <button onClick={() => exec(() => removeProjectMember(p.id, m.user_id), { success: "Removed" })} aria-label="Remove member" className="rounded p-1.5 text-ink-3 hover:bg-muted"><Trash2 className="size-4" /></button> : null}
                </> : <span className="text-xs text-ink-3">{m.role}</span>}
              </li>
            ))}
          </ul>
          {manage ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input type="email" placeholder="colleague@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
              <Select value={role} onChange={(e) => setRole(e.target.value as "member")} className="sm:w-40" aria-label="Role"><option value="member">Member</option><option value="manager">Project manager</option><option value="viewer">Viewer</option></Select>
              <Button onClick={() => exec(() => addProjectMember(p.id, email, role), { success: "Member added", onSuccess: () => setEmail("") })} loading={pending} disabled={!email}><UserPlus />Add</Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {tab === "history" ? (
        <ul className="space-y-3">{data.activity.length ? data.activity.map((a) => (
          <li key={a.id} className="text-[13px] text-ink-2"><b className="font-medium">{name(a.actor_id)}</b> {a.action.replace(/[._]/g, " ")} <span className="text-ink-3">· {relTime(a.created_at)}</span></li>
        )) : <p className="text-sm text-ink-3">No activity yet.</p>}</ul>
      ) : null}
    </Dialog>
  );
}
