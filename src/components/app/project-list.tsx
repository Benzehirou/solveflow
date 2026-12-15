"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, FolderOpen } from "lucide-react";
import { Badge, EmptyState, Progress, Select, Input, type BadgeTone } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/client";
import { STAGES } from "@/lib/stages";
import { fmtDate, relTime, cn } from "@/lib/utils";

export type ProjectRow = { id: string; code: string; name: string; status: string; priority: string; current_stage: number; owner: string; completion: number; overdue: boolean; attention: boolean; target_date: string | null; updated_at: string; created_at: string; department: string | null; awaiting: boolean };

export const STATUS_TONE: Record<string, BadgeTone> = { draft: "gray", active: "blue", pending_approval: "amber", completed: "green", archived: "gray" };
export const PRIORITY_TONE: Record<string, BadgeTone> = { low: "gray", medium: "blue", high: "amber", critical: "red" };
const PRIORITY_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function ProjectList({ projects, compact }: { projects: ProjectRow[]; compact?: boolean }) {
  const [filter, setFilter] = React.useState("all");
  const [sort, setSort] = React.useState("updated");
  const [q, setQ] = React.useState("");
  const filtered = projects
    .filter((p) => filter === "all" || (filter === "pending_approval" ? p.awaiting || p.status === "pending_approval" : p.status === filter))
    .filter((p) => !q || (p.name + p.code + p.owner).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => sort === "priority" ? PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] : sort === "owner" ? a.owner.localeCompare(b.owner) : sort === "status" ? a.status.localeCompare(b.status) : sort === "created" ? b.created_at.localeCompare(a.created_at) : b.updated_at.localeCompare(a.updated_at));
  const count = (f: string) => projects.filter((p) => f === "all" || (f === "pending_approval" ? p.awaiting || p.status === "pending_approval" : p.status === f)).length;
  return (
    <div>
      {!compact ? (
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs value={filter} onChange={setFilter} tabs={[["all", "All projects"], ["active", "Active"], ["completed", "Completed"], ["draft", "Draft"], ["pending_approval", "Pending approval"], ["archived", "Archived"]].map(([id, label]) => ({ id, label, count: count(id) }))} />
          <div className="flex gap-2">
            <Input placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} className="h-9 md:w-56" aria-label="Search projects" />
            <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 w-40" aria-label="Sort by">
              <option value="updated">Last updated</option><option value="created">Date created</option><option value="priority">Priority</option><option value="owner">Owner</option><option value="status">Status</option>
            </Select>
          </div>
        </div>
      ) : null}
      {filtered.length === 0 ? (
        <EmptyState icon={<FolderOpen />} title={projects.length ? "No projects match this filter" : "No projects yet"} description={projects.length ? "Try another filter or search." : "Create your first project to start a structured investigation."}
          action={projects.length ? undefined : <Link href="/app/projects/new" className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-white">Create project</Link>} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="divide-y divide-line">
            {filtered.map((p) => (
              <li key={p.id}>
                <Link href={`/app/projects/${p.id}`} className="group grid grid-cols-1 gap-3 px-5 py-4 transition hover:bg-subtle md:grid-cols-[1fr_180px_160px_24px] md:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium text-ink">{p.name}</span>
                      <Badge tone={STATUS_TONE[p.status]}>{p.status.replace("_", " ")}</Badge>
                      <Badge tone={PRIORITY_TONE[p.priority]}>{p.priority}</Badge>
                      {p.overdue ? <Badge tone="red">Overdue</Badge> : null}
                      {p.awaiting ? <Badge tone="amber">Awaiting approval</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-ink-3">{p.code} · {p.owner}{p.department ? ` · ${p.department}` : ""} · updated {relTime(p.updated_at)}</p>
                  </div>
                  <div>
                    <p className="mb-1 text-[12px] text-ink-3">Stage {STAGES[p.current_stage - 1].roman} · {STAGES[p.current_stage - 1].name}</p>
                    <Progress value={p.completion} tone={p.completion === 100 ? "success" : "primary"} />
                  </div>
                  <p className={cn("text-[12.5px]", p.overdue ? "text-danger" : "text-ink-3")}>Target {fmtDate(p.target_date)}</p>
                  <ArrowUpRight className="hidden size-4 text-ink-3 group-hover:text-primary md:block" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
