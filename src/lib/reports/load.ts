import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportData } from "./assemble";

/** Loads all project data needed for a report using the given client (RLS-scoped user client, or admin for share links). */
export async function loadReportData(sb: SupabaseClient, projectId: string): Promise<ReportData & { orgName: string | null }> {
  const [project, problem, stages, evidence, findings, analyses, rootCauses, solutions, decision, tasks, risks, kpis, measurements, tests, reviews, members, approvals] = await Promise.all([
    sb.from("projects").select("*, organizations(name), profiles!projects_owner_id_fkey(id, full_name, email)").eq("id", projectId).single(),
    sb.from("problem_definitions").select("*").eq("project_id", projectId).maybeSingle(),
    sb.from("stage_records").select("*").eq("project_id", projectId).order("stage"),
    sb.from("data_sources").select("id, title, kind, source, source_date, category, reliability, summary, description").eq("project_id", projectId).order("created_at"),
    sb.from("data_findings").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("analyses").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("root_causes").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("solutions").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("decisions").select("*").eq("project_id", projectId).maybeSingle(),
    sb.from("implementation_tasks").select("*").eq("project_id", projectId).order("sort_order").order("start_date"),
    sb.from("risks").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("kpis").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("kpi_measurements").select("*").eq("project_id", projectId).order("measured_on"),
    sb.from("test_results").select("*").eq("project_id", projectId).order("created_at"),
    sb.from("improvement_reviews").select("*").eq("project_id", projectId).order("review_date"),
    sb.from("project_members").select("user_id, profiles(id, full_name, email)").eq("project_id", projectId),
    sb.from("stage_approvals").select("*").eq("project_id", projectId).order("created_at"),
  ]);
  if (project.error || !project.data) throw new Error("Project not found");
  const scores = decision.data ? (await sb.from("solution_scores").select("*").eq("decision_id", decision.data.id)).data ?? [] : [];
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const owner = (project.data as any).profiles;
  const people = [owner, ...((members.data ?? []) as any[]).map((m) => m.profiles)].filter(Boolean)
    .map((u: any) => ({ id: u.id, name: u.full_name || u.email }));
  const extraIds = [...new Set([decision.data?.approved_by, ...(tasks.data ?? []).flatMap((t: any) => [t.assignee_id, t.manager_id])].filter((x) => x && !people.some((p) => p.id === x)))];
  if (extraIds.length) {
    const { data: extra } = await sb.from("profiles").select("id, full_name, email").in("id", extraIds as string[]);
    for (const u of extra ?? []) people.push({ id: u.id, name: u.full_name || u.email });
  }
  return {
    project: project.data, problem: problem.data, stages: stages.data ?? [], evidence: evidence.data ?? [], findings: findings.data ?? [],
    analyses: analyses.data ?? [], rootCauses: rootCauses.data ?? [], solutions: solutions.data ?? [], decision: decision.data, scores,
    tasks: tasks.data ?? [], risks: risks.data ?? [], kpis: kpis.data ?? [], measurements: measurements.data ?? [], tests: tests.data ?? [],
    reviews: reviews.data ?? [], members: people, stageApprovals: approvals.data ?? [], orgName: (project.data as any).organizations?.name ?? null,
  };
}
