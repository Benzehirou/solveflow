import Link from "next/link";
import { FolderKanban, Activity, CheckCircle2, AlertTriangle, Plus, Clock, Sparkles, ShieldCheck, TrendingUp, TrendingDown } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { listProjects, completion, needsAttention } from "@/lib/queries";
import { toRows } from "@/lib/project-rows";
import { ProjectList } from "@/components/app/project-list";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui/primitives";
import { buttonVariants } from "@/components/ui/button";
import { STAGES } from "@/lib/stages";
import { fmtDate, relTime } from "@/lib/utils";
import { kpiComparison } from "@/lib/reports/assemble";

export const metadata = { title: "Dashboard" };

const ACTION_LABEL: Record<string, string> = {
  "project.created": "created the project", "stage.completed": "completed a stage", "stage.approval_requested": "requested stage approval", "stage.approved": "approved a stage",
  "stage.rejected": "returned a stage for changes", "stage.advanced": "moved to the next stage", "decision.approved": "approved the solution decision", "evidence.uploaded": "uploaded evidence",
  "ai.recommendation_applied": "applied an AI suggestion", "report.created": "created a report", "task.status_changed": "updated a task", "member.added": "added a team member",
};

export default async function Dashboard() {
  const s = await requireUser();
  const projects = await listProjects(s.supabase);
  const ids = projects.map((p) => p.id);
  const todayIso = new Date().toISOString().slice(0, 10);
  const in14 = new Date(new Date().getTime() + 14 * 86400000).toISOString().slice(0, 10);
  const [activity, approvals, tasks, recs, kpis, measures] = ids.length ? await Promise.all([
    s.supabase.from("activity_logs").select("id, action, created_at, project_id, details, profiles(full_name, email)").in("project_id", ids).order("created_at", { ascending: false }).limit(8),
    s.supabase.from("stage_approvals").select("id, project_id, stage, created_at, profiles!stage_approvals_requested_by_fkey(full_name, email)").eq("status", "pending").in("project_id", ids).limit(10),
    s.supabase.from("implementation_tasks").select("id, title, due_date, project_id, status").eq("assignee_id", s.user.id).neq("status", "done").lte("due_date", in14).order("due_date").limit(8),
    s.supabase.from("ai_recommendations").select("id, project_id, stage, kind, created_at").eq("status", "pending").in("project_id", ids).order("created_at", { ascending: false }).limit(6),
    s.supabase.from("kpis").select("*").in("project_id", ids).limit(200),
    s.supabase.from("kpi_measurements").select("*").in("project_id", ids).limit(2000),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const byId = new Map(projects.map((p) => [p.id, p]));
  const active = projects.filter((p) => p.status === "active" || p.status === "pending_approval").length;
  const completed = projects.filter((p) => p.status === "completed").length;
  const attention = projects.filter(needsAttention).length;
  const avg = projects.length ? Math.round(projects.reduce((a, p) => a + completion(p), 0) / projects.length) : 0;
  const kc = kpiComparison(kpis.data ?? [], measures.data ?? []);
  const measured = kc.filter((k) => k.after !== null);
  const firstName = (s.profile.full_name || "").split(" ")[0] || "there";
  const resume = projects.find((p) => p.status === "active");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
      <PageHeader title={`Welcome back, ${firstName}`} description={resume ? `Pick up where you left off: ${resume.name} — Stage ${STAGES[resume.current_stage - 1].roman}, ${STAGES[resume.current_stage - 1].name}.` : "Start by describing a business problem you want to solve."}
        actions={<>{resume ? <Link href={`/app/projects/${resume.id}`} className={buttonVariants({ variant: "secondary" })}>Resume project</Link> : null}<Link href="/app/projects/new" className={buttonVariants()}><Plus />New project</Link></>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total projects" value={projects.length} icon={<FolderKanban />} />
        <Stat label="Active" value={active} icon={<Activity />} />
        <Stat label="Completed" value={completed} icon={<CheckCircle2 />} />
        <Stat label="Need attention" value={attention} icon={<AlertTriangle />} hint="Overdue, critical or awaiting approval" />
        <Stat label="Avg. completion" value={`${avg}%`} icon={<TrendingUp />} hint="Stages approved across projects" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Recent projects" action={<Link href="/app/projects" className="text-[13px] font-medium text-primary">View all</Link>} />
            <CardBody><ProjectList projects={toRows(projects.slice(0, 6))} compact /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Performance indicators" description="KPIs with recorded before-and-after measurements across your projects" />
            <CardBody>
              {measured.length ? (
                <ul className="divide-y divide-line">{measured.slice(0, 8).map((k, i) => (
                  <li key={i} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="text-ink-2">{k.name}</span>
                    <span className="flex items-center gap-2 tabular-nums text-ink-3">{String(k.before ?? "—")} → <b className="text-ink">{String(k.after)}</b>{k.unit}
                      {k.improved ? <TrendingUp className="size-4 text-success" /> : <TrendingDown className="size-4 text-danger" />}</span>
                  </li>))}</ul>
              ) : <EmptyState title="No measured results yet" description="KPI results appear here once teams record measurements in Stage VII." />}
            </CardBody>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Pending approvals" />
            <CardBody className="pt-3">
              {approvals.data?.length ? <ul className="space-y-2">{approvals.data.map((a) => (
                <li key={a.id}><Link href={`/app/projects/${a.project_id}?stage=${a.stage}`} className="flex items-start gap-3 rounded-xl p-2 hover:bg-subtle">
                  <ShieldCheck className="mt-0.5 size-4 text-warning" /><span className="text-[13px]"><b className="font-medium text-ink">{byId.get(a.project_id)?.name}</b><span className="block text-ink-3">Stage {STAGES[a.stage - 1].roman} · {relTime(a.created_at)}</span></span>
                </Link></li>))}</ul> : <p className="text-[13px] text-ink-3">Nothing waiting for approval.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Upcoming deadlines" description="Your tasks due in the next 14 days" />
            <CardBody className="pt-3">
              {tasks.data?.length ? <ul className="space-y-2">{tasks.data.map((t) => (
                <li key={t.id}><Link href={`/app/projects/${t.project_id}?stage=6`} className="flex items-start gap-3 rounded-xl p-2 hover:bg-subtle">
                  <Clock className={t.due_date && t.due_date < todayIso ? "mt-0.5 size-4 text-danger" : "mt-0.5 size-4 text-ink-3"} />
                  <span className="text-[13px]"><span className="font-medium text-ink">{t.title}</span><span className="block text-ink-3">{byId.get(t.project_id)?.name} · due {fmtDate(t.due_date)}</span></span>
                </Link></li>))}</ul> : <p className="text-[13px] text-ink-3">No upcoming deadlines.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="AI recommendations" description="Suggestions waiting for your review" />
            <CardBody className="pt-3">
              {recs.data?.length ? <ul className="space-y-2">{recs.data.map((r) => (
                <li key={r.id}><Link href={`/app/projects/${r.project_id}?stage=${r.stage}`} className="flex items-start gap-3 rounded-xl p-2 hover:bg-subtle">
                  <Sparkles className="mt-0.5 size-4 text-secondary" /><span className="text-[13px]"><span className="font-medium text-ink">{r.kind.replace(/_/g, " ")}</span><span className="block text-ink-3">{byId.get(r.project_id)?.name} · Stage {STAGES[r.stage - 1].roman}</span></span>
                </Link></li>))}</ul> : <p className="text-[13px] text-ink-3">No pending AI suggestions.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Recent activity" />
            <CardBody className="pt-3">
              {activity.data?.length ? <ul className="space-y-3">{activity.data.map((a) => {
                const who = (a as unknown as { profiles: { full_name: string; email: string } | null }).profiles;
                return <li key={a.id} className="text-[13px] text-ink-3"><b className="font-medium text-ink">{who?.full_name || who?.email || "Someone"}</b> {ACTION_LABEL[a.action] ?? a.action.replace(/[._]/g, " ")} in <Link className="text-ink-2 hover:text-primary" href={`/app/projects/${a.project_id}`}>{byId.get(a.project_id!)?.name}</Link> <span className="block text-[11.5px]">{relTime(a.created_at)}</span></li>;
              })}</ul> : <p className="text-[13px] text-ink-3">No activity yet.</p>}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
