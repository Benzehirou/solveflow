import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { Workspace } from "@/components/workspace/workspace";
import { isStage } from "@/lib/stages";
import type { WorkspaceData, Person } from "@/components/workspace/types";

export async function generateMetadata({ params }: PageProps<"/app/projects/[id]">) {
  const { id } = await params;
  const s = await requireUser();
  const { data } = await s.supabase.from("projects").select("name").eq("id", id).maybeSingle();
  return { title: data?.name ?? "Project" };
}

export default async function ProjectPage({ params, searchParams }: PageProps<"/app/projects/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await requireUser();
  const sb = s.supabase;
  const { data: access } = await sb.rpc("project_access", { p_project: id });
  if (!access) notFound();

  const q = <T,>(p: PromiseLike<{ data: T | null }>) => p.then((r) => r.data);
  const [project, problem, stages, evidence, findings, analyses, rootCauses, solutions, decision, tasks, deps, risks, kpis, measurements, tests, reviews, approvals, recommendations, comments, activity, members] = await Promise.all([
    q(sb.from("projects").select("*, organizations(id, name, settings), departments(name)").eq("id", id).single()),
    q(sb.from("problem_definitions").select("*").eq("project_id", id).single()),
    q(sb.from("stage_records").select("*").eq("project_id", id).order("stage")),
    q(sb.from("data_sources").select("id, title, kind, source, source_date, description, category, reliability, file_name, mime_type, size_bytes, summary, processing_status, processing_error, uploaded_by, created_at").eq("project_id", id).order("created_at")),
    q(sb.from("data_findings").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("analyses").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("root_causes").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("solutions").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("decisions").select("*").eq("project_id", id).maybeSingle()),
    q(sb.from("implementation_tasks").select("*").eq("project_id", id).order("sort_order").order("created_at")),
    q(sb.from("task_dependencies").select("*").eq("project_id", id)),
    q(sb.from("risks").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("kpis").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("kpi_measurements").select("*").eq("project_id", id).order("measured_on")),
    q(sb.from("test_results").select("*").eq("project_id", id).order("created_at")),
    q(sb.from("improvement_reviews").select("*").eq("project_id", id).order("review_date")),
    q(sb.from("stage_approvals").select("*").eq("project_id", id).order("created_at", { ascending: false })),
    q(sb.from("ai_recommendations").select("*").eq("project_id", id).eq("status", "pending").order("created_at", { ascending: false })),
    q(sb.from("comments").select("*").eq("project_id", id).order("created_at").limit(300)),
    q(sb.from("activity_logs").select("*").eq("project_id", id).order("created_at", { ascending: false }).limit(50)),
    q(sb.from("project_members").select("user_id, role, profiles(id, full_name, email)").eq("project_id", id)),
  ]);
  if (!project) notFound();
  const scores = decision ? (await sb.from("solution_scores").select("*").eq("decision_id", (decision as { id: string }).id)).data ?? [] : [];
  const { data: conv } = await sb.from("ai_conversations").select("id, stage").eq("project_id", id);
  const convIds = (conv ?? []).map((c) => c.id);
  const messages = convIds.length ? (await sb.from("ai_messages").select("id, conversation_id, role, content, structured, feedback, created_at, author_id").in("conversation_id", convIds).order("created_at").limit(400)).data ?? [] : [];
  const stageOfConv = new Map((conv ?? []).map((c) => [c.id, c.stage]));

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const people = new Map<string, Person>();
  const { data: owner } = await sb.from("profiles").select("id, full_name, email").eq("id", (project as any).owner_id).maybeSingle();
  if (owner) people.set(owner.id, { id: owner.id, name: owner.full_name || owner.email, email: owner.email, role: "Owner" });
  for (const m of (members ?? []) as any[]) if (m.profiles) people.set(m.user_id, { id: m.user_id, name: m.profiles.full_name || m.profiles.email, email: m.profiles.email, role: m.role });
  if ((project as any).organization_id) {
    const { data: orgPeople } = await sb.from("organization_members").select("user_id, role, profiles(id, full_name, email)").eq("organization_id", (project as any).organization_id);
    for (const m of (orgPeople ?? []) as any[]) if (m.profiles && !people.has(m.user_id)) people.set(m.user_id, { id: m.user_id, name: m.profiles.full_name || m.profiles.email, email: m.profiles.email, role: `org:${m.role}` });
  }
  const template = (project as any).template_id ? (await sb.from("templates").select("*").eq("id", (project as any).template_id).maybeSingle()).data : null;
  const requireApproval = (project as any).organizations ? (project as any).organizations.settings?.require_stage_approval !== false : false;

  const data: WorkspaceData = {
    project: project as any, problem: (problem ?? {}) as any, stages: (stages ?? []) as any[], evidence: (evidence ?? []) as any[], findings: (findings ?? []) as any[],
    analyses: (analyses ?? []) as any[], rootCauses: (rootCauses ?? []) as any[], solutions: (solutions ?? []) as any[], decision: decision as any, scores,
    tasks: (tasks ?? []) as any[], deps: (deps ?? []) as any[], risks: (risks ?? []) as any[], kpis: (kpis ?? []) as any[], measurements: (measurements ?? []) as any[],
    tests: (tests ?? []) as any[], reviews: (reviews ?? []) as any[], approvals: (approvals ?? []) as any[], recommendations: (recommendations ?? []) as any[],
    messages: messages.map((m) => ({ ...m, stage: stageOfConv.get(m.conversation_id) })), comments: (comments ?? []) as any[], activity: (activity ?? []) as any[],
    people: [...people.values()], members: (members ?? []) as any[], template, requireApproval,
  };
  const stageParam = Number(sp.stage);
  return <Workspace data={data} access={access as "manage" | "edit" | "view"} userId={s.user.id}
    initialStage={isStage(stageParam) ? stageParam : (project as any).current_stage} initialPanel={sp.panel === "ai" ? "ai" : "work"} />;
}
