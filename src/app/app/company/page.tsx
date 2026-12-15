import Link from "next/link";
import { AlertTriangle, CheckCircle2, FolderKanban, Gauge, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listProjects, completion, isOverdue } from "@/lib/queries";
import { toRows } from "@/lib/project-rows";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Select, Stat } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { SimpleBars } from "@/components/charts";
import { ProjectList } from "@/components/app/project-list";
import { STAGES } from "@/lib/stages";
import { CreateOrg, OrgAdmin } from "./org-admin";

export const metadata = { title: "Company Workspace" };

const PERIODS = { "30": "Last 30 days", "90": "Last 90 days", "365": "Last 12 months", all: "All time" } as const;

export default async function Page({ searchParams }: PageProps<"/app/company">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const s = await requireUser();
  if (!s.memberships.length) return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-8">
      <PageHeader title="Company Workspace" description="Create an organization to collaborate with colleagues, manage departments and see executive dashboards." />
      <CreateOrg />
    </div>
  );
  const membership = s.memberships.find((m) => m.organization_id === one("org")) ?? s.memberships[0];
  const orgId = membership.organization_id;
  const isAdmin = membership.role === "org_admin";
  const sees = isAdmin || membership.role === "department_manager";

  const [{ data: departments }, { data: members }, { data: invitations }, all] = await Promise.all([
    s.supabase.from("departments").select("id, name, manager_id").eq("organization_id", orgId).order("name"),
    s.supabase.from("organization_members").select("user_id, role, department_id, profiles(full_name, email)").eq("organization_id", orgId),
    isAdmin ? s.supabase.from("invitations").select("id, email, role, expires_at, accepted_at").eq("organization_id", orgId).is("accepted_at", null).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    listProjects(s.supabase),
  ]);
  const people = (members ?? []).map((m) => { const p = m.profiles as unknown as { full_name: string; email: string } | null; return { id: m.user_id as string, name: p?.full_name || p?.email || "—", email: p?.email ?? "", role: m.role as string, department_id: m.department_id as string | null }; });

  const period = (one("period") || "all") as keyof typeof PERIODS;
  const since = period === "all" ? null : new Date(new Date().getTime() - Number(period) * 86400000).toISOString();
  const projects = all.filter((p) => p.organization_id === orgId
    && (!one("department") || p.department_id === one("department")) && (!one("manager") || p.owner_id === one("manager"))
    && (!one("status") || p.status === one("status")) && (!one("priority") || p.priority === one("priority")) && (!since || p.created_at >= since));
  const ids = projects.map((p) => p.id);
  const [{ data: tasks }, { data: kpis }, { data: ms }] = ids.length ? await Promise.all([
    s.supabase.from("implementation_tasks").select("project_id, status, due_date, budget, actual_cost").in("project_id", ids),
    s.supabase.from("kpis").select("id, project_id, target, direction").in("project_id", ids),
    s.supabase.from("kpi_measurements").select("kpi_id, value, phase, measured_on").in("project_id", ids).eq("phase", "after").order("measured_on"),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const latest = new Map<string, number>(); for (const m of ms ?? []) latest.set(m.kpi_id, Number(m.value));
  const measured = (kpis ?? []).filter((k) => latest.has(k.id) && k.target != null);
  const met = measured.filter((k) => k.direction === "decrease" ? latest.get(k.id)! <= Number(k.target) : latest.get(k.id)! >= Number(k.target)).length;
  const budget = (tasks ?? []).reduce((a, t) => a + (Number(t.budget) || 0), 0);
  const spent = (tasks ?? []).reduce((a, t) => a + (Number(t.actual_cost) || 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const overdueTasks = (tasks ?? []).filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
  const byStage = STAGES.map((st) => ({ name: st.roman, value: projects.filter((p) => p.current_stage === st.n && p.status !== "completed").length }));
  const byDept = (departments ?? []).map((d) => ({ name: d.name.slice(0, 18), value: projects.filter((p) => p.department_id === d.id).length })).filter((d) => d.value);
  const avg = projects.length ? Math.round(projects.reduce((a, p) => a + completion(p), 0) / projects.length) : 0;
  const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 0 });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      <PageHeader title={membership.organizations.name} description="Company workspace and executive overview" breadcrumbs={[{ label: "Dashboard", href: "/app" }, { label: "Company" }]}
        actions={s.memberships.length > 1 ? <form className="flex gap-2"><Select name="org" defaultValue={orgId} aria-label="Organization">{s.memberships.map((m) => <option key={m.organization_id} value={m.organization_id}>{m.organizations.name}</option>)}</Select><button className={buttonVariants({ variant: "secondary" })}>Switch</button></form> : null} />
      {sees ? (
        <section className="space-y-5">
          <form className="flex flex-wrap items-end gap-2 rounded-2xl bg-subtle p-3">
            <input type="hidden" name="org" value={orgId} />
            <Select name="department" defaultValue={one("department")} className="w-44" aria-label="Department"><option value="">All departments</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
            <Select name="manager" defaultValue={one("manager")} className="w-44" aria-label="Manager"><option value="">All managers</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
            <Select name="status" defaultValue={one("status")} className="w-40" aria-label="Status"><option value="">Any status</option>{["draft", "active", "pending_approval", "completed", "archived"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}</Select>
            <Select name="priority" defaultValue={one("priority")} className="w-36" aria-label="Priority"><option value="">Any priority</option>{["low", "medium", "high", "critical"].map((x) => <option key={x} value={x}>{x}</option>)}</Select>
            <Select name="period" defaultValue={period} className="w-40" aria-label="Period">{Object.entries(PERIODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <button className={buttonVariants({ size: "sm" })}>Apply</button>
            <Link href={`/app/company?org=${orgId}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>Reset</Link>
          </form>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Projects" value={projects.length} hint={`${projects.filter((p) => p.status === "active").length} active`} icon={<FolderKanban />} />
            <Stat label="Completed" value={projects.filter((p) => p.status === "completed").length} hint={`Avg. progress ${avg}%`} icon={<CheckCircle2 />} />
            <Stat label="Overdue" value={projects.filter(isOverdue).length} hint={`${overdueTasks} overdue task(s)`} icon={<AlertTriangle />} />
            <Stat label="KPI targets met" value={measured.length ? `${met}/${measured.length}` : "—"} hint={measured.length ? "Latest post-implementation values" : "No post-implementation data"} icon={<Gauge />} />
            <Stat label="Spend vs plan" value={budget ? `${Math.round((spent / budget) * 100)}%` : "—"} hint={budget ? `${money(spent)} of ${money(budget)}` : "No task budgets"} icon={<Wallet />} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card><CardHeader title="Open projects by stage" /><CardBody>{projects.length ? <SimpleBars data={byStage} /> : <EmptyState title="No projects match" />}</CardBody></Card>
            <Card><CardHeader title="Projects by department" /><CardBody>{byDept.length ? <SimpleBars data={byDept} color="#7c3aed" /> : <EmptyState title="No departmental data" description="Assign projects to departments to compare them." />}</CardBody></Card>
          </div>
          <ProjectList projects={toRows(projects)} />
        </section>
      ) : <Card><CardBody className="text-sm text-ink-2">Executive dashboards are available to organization administrators and department managers. Your projects are on <Link href="/app/projects" className="text-primary">My Projects</Link>.</CardBody></Card>}
      <div className="mt-10">
        <OrgAdmin orgId={orgId} isAdmin={isAdmin} userId={s.user.id} org={{ name: membership.organizations.name, logo_url: membership.organizations.logo_url, require_stage_approval: membership.organizations.settings?.require_stage_approval !== false }}
          departments={departments ?? []} people={people} invitations={(invitations ?? []) as { id: string; email: string; role: string; expires_at: string }[]} />
      </div>
    </div>
  );
}
