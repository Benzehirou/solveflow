"use client";
import * as React from "react";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, Diamond, Link2, ListTodo } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, Progress, Select } from "@/components/ui/primitives";
import { Tabs, Dialog, useAction } from "@/components/ui/client";
import { upsertItem, deleteItem, updateTaskStatus, addDependency, removeDependency } from "@/server/actions/workspace";
import { BudgetChart } from "@/components/charts";
import { FormDialog, useEditor, type FieldSpec } from "./form-dialog";
import { fmtDate, cn, today } from "@/lib/utils";
import type { WorkspaceData, Access, Row } from "./types";

const COLS = [["todo", "To do"], ["in_progress", "In progress"], ["blocked", "Blocked"], ["done", "Done"]] as const;
const STATUS_TONE = { todo: "gray", in_progress: "blue", blocked: "red", done: "green" } as const;

export function TaskBoard({ data, access, views = ["list", "kanban", "gantt", "calendar", "raci", "budget"] }: { data: WorkspaceData; access: Access; views?: string[] }) {
  const ro = access === "view";
  const [view, setView] = React.useState(views[0]);
  const ed = useEditor<Record<string, unknown>>();
  const [depTask, setDepTask] = React.useState<Row | null>(null);
  const { exec, pending } = useAction();
  const pid = data.project.id;
  const name = (id?: string | null) => (id ? data.people.find((p) => p.id === id)?.name ?? "—" : "Unassigned");
  const peopleOpts = [{ value: "", label: "Unassigned" }, ...data.people.map((p) => ({ value: p.id, label: p.name }))];
  const fields: FieldSpec[] = [
    { name: "title", label: "Task", type: "text", required: true, wide: true },
    { name: "assignee_id", label: "Assigned to", type: "select", options: peopleOpts }, { name: "manager_id", label: "Responsible manager", type: "select", options: peopleOpts },
    { name: "start_date", label: "Start", type: "date" }, { name: "due_date", label: "Deadline", type: "date" },
    { name: "status", label: "Status", type: "select", options: COLS.map(([v, l]) => ({ value: v, label: l })) }, { name: "progress", label: "Progress %", type: "number" },
    { name: "budget", label: "Budget", type: "number" }, { name: "actual_cost", label: "Actual cost", type: "number" },
    { name: "hours_logged", label: "Hours logged", type: "number" }, { name: "parent_id", label: "Parent task (subtask of)", type: "select", options: [{ value: "", label: "None" }, ...data.tasks.filter((t) => !t.parent_id).map((t) => ({ value: t.id, label: t.title }))] },
    { name: "is_milestone", label: "Milestone", type: "checkbox" },
    { name: "description", label: "Description", type: "textarea" }, { name: "resources", label: "Required resources", type: "textarea" }, { name: "expected_outcome", label: "Expected outcome", type: "textarea" },
  ];
  const blank = { title: "", assignee_id: "", manager_id: "", start_date: today(), due_date: "", status: "todo", progress: 0, budget: "", actual_cost: "", hours_logged: 0, parent_id: "", is_milestone: false, description: "", resources: "", expected_outcome: "" };
  const edit = (t: Row) => ed.openEdit(t.id, Object.fromEntries(Object.keys(blank).map((k) => [k, t[k] ?? (blank as Row)[k]])));
  const save = (v: Record<string, unknown>) => exec(() => upsertItem("implementation_tasks", pid, ed.id, {
    ...v, assignee_id: v.assignee_id || null, manager_id: v.manager_id || null, parent_id: v.parent_id || null, start_date: v.start_date || null, due_date: v.due_date || null,
    budget: v.budget === "" ? null : v.budget, actual_cost: v.actual_cost === "" ? null : v.actual_cost,
  }), { success: "Task saved", onSuccess: ed.close });
  const overall = data.tasks.length ? Math.round(data.tasks.reduce((a, t) => a + t.progress, 0) / data.tasks.length) : 0;

  return (
    <Card>
      <CardHeader title="Implementation plan" description={`${data.tasks.length} tasks · ${overall}% complete`} action={!ro ? <Button size="sm" onClick={() => ed.openNew(blank)}><Plus />Add task</Button> : null} />
      <CardBody className="space-y-4">
        <Progress value={overall} tone={overall === 100 ? "success" : "primary"} />
        <Tabs value={view} onChange={setView} tabs={views.map((v) => ({ id: v, label: { list: "Task list", kanban: "Kanban", gantt: "Gantt", calendar: "Calendar", raci: "Responsibilities", budget: "Budget" }[v] }))} />
        {!data.tasks.length ? <EmptyState icon={<ListTodo />} title="No tasks yet" description="Add tasks manually, or ask the AI to convert the approved solution into a plan." /> : (
          <>
            {view === "list" ? <TaskList data={data} ro={ro} onEdit={edit} onDeps={setDepTask} name={name} /> : null}
            {view === "kanban" ? <Kanban data={data} ro={ro} onEdit={edit} name={name} /> : null}
            {view === "gantt" ? <Gantt data={data} /> : null}
            {view === "calendar" ? <Calendar data={data} /> : null}
            {view === "raci" ? <Raci data={data} name={name} /> : null}
            {view === "budget" ? <Budget data={data} /> : null}
          </>
        )}
      </CardBody>
      <FormDialog open={ed.open} onClose={ed.close} title={ed.id ? "Edit task" : "Add task"} fields={fields} initial={ed.initial ?? {}} onSubmit={save} pending={pending} />
      <DepsDialog task={depTask} data={data} onClose={() => setDepTask(null)} />
    </Card>
  );
}

function TaskList({ data, ro, onEdit, onDeps, name }: { data: WorkspaceData; ro: boolean; onEdit: (t: Row) => void; onDeps: (t: Row) => void; name: (id?: string | null) => string }) {
  const { exec } = useAction();
  const ordered = data.tasks.filter((t) => !t.parent_id).flatMap((t) => [t, ...data.tasks.filter((c) => c.parent_id === t.id)]);
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
      <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Task</th><th className="pb-2 font-medium">Owner</th><th className="pb-2 font-medium">Start</th><th className="pb-2 font-medium">Deadline</th><th className="pb-2 font-medium">Status</th><th className="pb-2 font-medium">Progress</th><th /></tr></thead>
      <tbody className="divide-y divide-line">{ordered.map((t) => {
        const late = t.due_date && t.status !== "done" && t.due_date < today();
        const deps = data.deps.filter((d) => d.task_id === t.id).length;
        return (
          <tr key={t.id}>
            <td className={cn("py-2.5 pr-2", t.parent_id && "pl-6")}><span className="flex items-center gap-1.5 font-medium">{t.is_milestone ? <Diamond className="size-3.5 text-secondary" /> : null}{t.title}</span>{deps ? <span className="text-[11.5px] text-ink-3">depends on {deps}</span> : null}</td>
            <td><span className="flex items-center gap-1.5">{t.assignee_id ? <Avatar name={name(t.assignee_id)} className="size-6 text-[9px]" /> : null}{name(t.assignee_id)}</span></td>
            <td>{fmtDate(t.start_date)}</td><td className={late ? "font-medium text-danger" : ""}>{fmtDate(t.due_date)}</td>
            <td>{ro ? <Badge tone={STATUS_TONE[t.status as keyof typeof STATUS_TONE]}>{t.status.replace("_", " ")}</Badge> :
              <Select className="h-7 w-32 text-[12px]" value={t.status} onChange={(e) => exec(() => updateTaskStatus(data.project.id, t.id, e.target.value as "todo"))} aria-label="Status">{COLS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</td>
            <td className="w-28"><Progress value={t.progress} /></td>
            <td className="whitespace-nowrap text-right">{!ro ? <>
              <button className="rounded p-1.5 hover:bg-muted" aria-label="Dependencies" onClick={() => onDeps(t)}><Link2 className="size-3.5" /></button>
              <button className="rounded p-1.5 hover:bg-muted" aria-label="Edit task" onClick={() => onEdit(t)}><Pencil className="size-3.5" /></button>
              <button className="rounded p-1.5 hover:bg-muted" aria-label="Delete task" onClick={() => confirm("Delete this task?") && exec(() => deleteItem("implementation_tasks", data.project.id, t.id))}><Trash2 className="size-3.5" /></button></> : null}</td>
          </tr>);
      })}</tbody></table></div>
  );
}

function Kanban({ data, ro, onEdit, name }: { data: WorkspaceData; ro: boolean; onEdit: (t: Row) => void; name: (id?: string | null) => string }) {
  const { exec } = useAction();
  const [drag, setDrag] = React.useState<string | null>(null);
  const [over, setOver] = React.useState<string | null>(null);
  const move = (id: string, status: string) => exec(() => updateTaskStatus(data.project.id, id, status as "todo"));
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {COLS.map(([col, label]) => {
        const items = data.tasks.filter((t) => t.status === col);
        return (
          <div key={col} onDragOver={(e) => { if (!ro) { e.preventDefault(); setOver(col); } }} onDragLeave={() => setOver(null)}
            onDrop={() => { if (drag) move(drag, col); setDrag(null); setOver(null); }}
            className={cn("min-h-40 rounded-2xl bg-subtle p-2.5 transition", over === col && "ring-2 ring-primary")}>
            <p className="mb-2 flex items-center justify-between px-1 text-[12.5px] font-semibold text-ink-2">{label}<span className="rounded-full bg-white px-2 text-[11px] text-ink-3">{items.length}</span></p>
            <div className="space-y-2">{items.map((t) => (
              <div key={t.id} draggable={!ro} onDragStart={() => setDrag(t.id)} className="cursor-grab rounded-xl border border-line bg-white p-3 shadow-[var(--shadow-card)] active:cursor-grabbing">
                <button onClick={() => !ro && onEdit(t)} className="text-left text-[13px] font-medium">{t.is_milestone ? "◆ " : ""}{t.title}</button>
                <div className="mt-2 flex items-center justify-between text-[11.5px] text-ink-3"><span>{name(t.assignee_id)}</span><span className={t.due_date && t.due_date < today() && t.status !== "done" ? "text-danger" : ""}>{fmtDate(t.due_date, { day: "numeric", month: "short" })}</span></div>
                {t.progress > 0 && t.status !== "done" ? <Progress value={t.progress} className="mt-2" /> : null}
                {!ro ? <Select className="mt-2 h-7 text-[11.5px] md:hidden" value={t.status} onChange={(e) => move(t.id, e.target.value)} aria-label="Move to">{COLS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select> : null}
              </div>
            ))}</div>
          </div>
        );
      })}
    </div>
  );
}

function Gantt({ data }: { data: WorkspaceData }) {
  const dated = data.tasks.filter((t) => t.start_date || t.due_date).map((t): Row => ({ ...t, s: t.start_date ?? t.due_date, e: t.due_date ?? t.start_date }));
  if (!dated.length) return <EmptyState title="Add dates to see the timeline" description="Tasks need a start date or deadline." />;
  const min = new Date(dated.map((t) => t.s).sort()[0] + "T00:00:00Z").getTime();
  const max = new Date(dated.map((t) => t.e).sort().at(-1) + "T00:00:00Z").getTime() + 86400000;
  const span = Math.max(max - min, 86400000 * 7);
  const pct = (d: string) => ((new Date(d + "T00:00:00Z").getTime() - min) / span) * 100;
  const weeks: number[] = []; for (let t = min; t < min + span; t += 7 * 86400000) weeks.push(t);
  const todayPct = pct(today());
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[220px_1fr] border-b border-line pb-1 text-[11px] text-ink-3"><span />
          <div className="relative h-5">{weeks.map((w) => <span key={w} className="absolute" style={{ left: `${((w - min) / span) * 100}%` }}>{new Date(w).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>)}</div></div>
        {dated.map((t) => {
          const left = pct(t.s), width = Math.max(pct(t.e) + (86400000 / span) * 100 - left, 1.2);
          return (
            <div key={t.id} className="grid grid-cols-[220px_1fr] items-center border-b border-line/60 py-1.5">
              <span className={cn("truncate pr-3 text-[12.5px]", t.parent_id && "pl-4")}>{t.title}</span>
              <div className="relative h-6">
                {todayPct >= 0 && todayPct <= 100 ? <span className="absolute inset-y-0 w-px bg-danger/50" style={{ left: `${todayPct}%` }} /> : null}
                {t.is_milestone ? <span className="absolute top-0.5 size-4 rotate-45 bg-secondary" style={{ left: `calc(${pct(t.e)}% - 8px)` }} title={`${t.title} · ${fmtDate(t.e)}`} /> :
                  <span className={cn("absolute top-0.5 h-5 overflow-hidden rounded-md", t.status === "done" ? "bg-success/70" : t.status === "blocked" ? "bg-danger/70" : "bg-primary/25")} style={{ left: `${left}%`, width: `${width}%` }} title={`${fmtDate(t.s)} → ${fmtDate(t.e)}`}>
                    <span className="block h-full bg-primary" style={{ width: `${t.status === "done" ? 0 : t.progress}%` }} /></span>}
              </div>
            </div>
          );
        })}
        <p className="mt-2 text-[11px] text-ink-3">Red line = today. Dependencies: {data.deps.length ? data.deps.map((d) => `${data.tasks.find((t) => t.id === d.depends_on_id)?.title} → ${data.tasks.find((t) => t.id === d.task_id)?.title}`).join("; ") : "none"}</p>
      </div>
    </div>
  );
}

function Calendar({ data }: { data: WorkspaceData }) {
  const [month, setMonth] = React.useState(() => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); });
  const first = (month.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => i - first + 1);
  const iso = (d: number) => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), d)).toISOString().slice(0, 10);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1)))} className="rounded-full p-1.5 hover:bg-muted" aria-label="Previous month"><ChevronLeft className="size-4" /></button>
        <p className="text-sm font-semibold">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
        <button onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)))} className="rounded-full p-1.5 hover:bg-muted" aria-label="Next month"><ChevronRight className="size-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-ink-3">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">{cells.map((d, i) => {
        const inMonth = d >= 1 && d <= days;
        const due = inMonth ? data.tasks.filter((t) => t.due_date === iso(d)) : [];
        const isToday = inMonth && iso(d) === today();
        return <div key={i} className={cn("min-h-20 rounded-lg p-1 text-left", inMonth ? "bg-subtle" : "", isToday && "ring-2 ring-primary")}>
          {inMonth ? <span className="text-[11px] text-ink-3">{d}</span> : null}
          {due.map((t) => <span key={t.id} className={cn("mt-0.5 block truncate rounded px-1 text-[10.5px]", t.status === "done" ? "bg-success-50 text-success" : t.is_milestone ? "bg-secondary-50 text-secondary" : "bg-primary-50 text-primary")} title={t.title}>{t.title}</span>)}
        </div>;
      })}</div>
    </div>
  );
}

function Raci({ data, name }: { data: WorkspaceData; name: (id?: string | null) => string }) {
  const people = data.people.filter((p) => data.tasks.some((t) => t.assignee_id === p.id || t.manager_id === p.id));
  if (!people.length) return <EmptyState title="No responsibilities assigned" description="Assign people and responsible managers to tasks." />;
  return (
    <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[12.5px]">
      <thead><tr className="text-left text-ink-3"><th className="pb-2 font-medium">Task</th>{people.map((p) => <th key={p.id} className="pb-2 text-center font-medium">{p.name}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{data.tasks.map((t) => <tr key={t.id}><td className="py-2 pr-2">{t.title}</td>{people.map((p) => <td key={p.id} className="text-center">
        {t.assignee_id === p.id ? <Badge tone="blue">R</Badge> : null}{t.manager_id === p.id ? <Badge tone="purple" className="ml-0.5">A</Badge> : null}</td>)}</tr>)}</tbody>
    </table><p className="mt-2 text-[11.5px] text-ink-3">R = responsible (assigned), A = accountable (responsible manager). Unassigned: {data.tasks.filter((t) => !t.assignee_id).length} task(s). {name(null) ? "" : ""}</p></div>
  );
}

function Budget({ data }: { data: WorkspaceData }) {
  const b = data.tasks.reduce((a, t) => a + (Number(t.budget) || 0), 0);
  const a = data.tasks.reduce((s, t) => s + (Number(t.actual_cost) || 0), 0);
  const proj = Number(data.project.budget) || null;
  const items = data.tasks.filter((t) => t.budget || t.actual_cost).map((t) => ({ name: t.title.slice(0, 22), budget: Number(t.budget) || 0, actual: Number(t.actual_cost) || 0 }));
  const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[["Project budget", proj === null ? "Not set" : money(proj)], ["Planned (tasks)", money(b)], ["Actual to date", money(a)], ["Variance", b ? `${a - b > 0 ? "+" : ""}${money(a - b)}` : "—"]].map(([l, v]) => <div key={l} className="rounded-xl bg-subtle p-3"><p className="text-[11.5px] text-ink-3">{l}</p><p className="mt-0.5 font-semibold tabular-nums">{v}</p></div>)}
      </div>
      {proj !== null && b > proj ? <p className="rounded-xl bg-warning-50 p-3 text-[13px] text-warning">Planned task budgets exceed the project budget by {money(b - proj)}.</p> : null}
      {items.length ? <BudgetChart items={items} /> : <EmptyState title="No budget figures" description="Add budget and actual cost to tasks to track spending." />}
    </div>
  );
}

function DepsDialog({ task, data, onClose }: { task: Row | null; data: WorkspaceData; onClose: () => void }) {
  const { exec, pending } = useAction();
  const [pick, setPick] = React.useState("");
  if (!task) return null;
  const deps = data.deps.filter((d) => d.task_id === task.id);
  return (
    <Dialog open={!!task} onClose={onClose} title="Dependencies" description={`“${task.title}” cannot start until these are done.`}>
      <ul className="mb-4 space-y-1.5">{deps.length ? deps.map((d) => <li key={d.depends_on_id} className="flex items-center justify-between rounded-lg bg-subtle px-3 py-2 text-sm">{data.tasks.find((t) => t.id === d.depends_on_id)?.title}
        <button onClick={() => exec(() => removeDependency(data.project.id, task.id, d.depends_on_id))} aria-label="Remove dependency"><Trash2 className="size-3.5 text-ink-3" /></button></li>) : <li className="text-sm text-ink-3">No dependencies.</li>}</ul>
      <div className="flex gap-2"><Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Depends on"><option value="">Choose a task…</option>{data.tasks.filter((t) => t.id !== task.id && !deps.some((d) => d.depends_on_id === t.id)).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>
        <Button disabled={!pick} loading={pending} onClick={() => exec(() => addDependency(data.project.id, task.id, pick), { success: "Dependency added", onSuccess: () => setPick("") })}>Add</Button></div>
    </Dialog>
  );
}
