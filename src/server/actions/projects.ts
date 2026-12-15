"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createProjectSchema, problemDefinitionSchema, type CreateProjectInput } from "@/lib/validation/project";
import { authed, must, check, run, requireProjectAccess, logActivity, ActionError, type ActionResult } from "@/lib/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStage } from "@/lib/stages";
import { runPreliminaryAssessment } from "@/lib/ai/orchestrator";

const uuid = z.string().uuid();

export async function preliminaryAssessment(input: Record<string, string>) {
  return run(async () => {
    const s = await authed();
    return runPreliminaryAssessment(s.user.id, input);
  });
}

export async function createProject(raw: CreateProjectInput): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const s = await authed();
    const input = createProjectSchema.parse(raw);
    if (input.organization_id && !s.memberships.some((m) => m.organization_id === input.organization_id)) {
      throw new ActionError("You are not a member of that organization.");
    }
    const project = must(await s.supabase.from("projects").insert({
      name: input.name, description: input.description, owner_id: s.user.id,
      organization_id: input.organization_id ?? null, department_id: input.department_id ?? null, template_id: input.template_id ?? null,
      category: input.category || "General", priority: input.priority, status: "active",
      start_date: input.start_date ?? null, target_date: input.target_date ?? null, budget: input.budget ?? null,
    }).select("id").single());

    check(await s.supabase.from("problem_definitions").update({
      title: input.name, description: input.problem.description, location: input.problem.location, started_on: input.problem.started_on,
      people_affected: input.problem.people_affected, frequency: input.problem.frequency, business_impact: input.problem.business_impact,
      previous_attempts: input.problem.previous_attempts, desired_performance: [input.outcome.desired_performance, input.outcome.target && `Target: ${input.outcome.target}`].filter(Boolean).join("\n"),
      objectives: input.outcome.objectives, constraints: input.outcome.constraints, available_budget: input.outcome.available_budget,
      severity: input.priority, updated_by: s.user.id,
    }).eq("project_id", project.id));

    if (input.preliminary_assessment) {
      await s.supabase.from("stage_records").update({ data: { preliminary_assessment: input.preliminary_assessment } }).eq("project_id", project.id).eq("stage", 1);
    }
    const notFound = await addMembersByEmail(s.supabase, project.id, input.organization_id ?? null, input.member_emails, s.user.id);
    revalidatePath("/app");
    return { id: project.id, notFound };
  });
}

async function addMembersByEmail(supabase: Awaited<ReturnType<typeof authed>>["supabase"], projectId: string, orgId: string | null, emails: string[], actor: string) {
  if (!emails.length) return [] as string[];
  const admin = createAdminClient();
  const { data: users } = await admin.from("profiles").select("id, email").in("email", emails.map((e) => e.toLowerCase()));
  let allowed = users ?? [];
  if (orgId) {
    const { data: members } = await admin.from("organization_members").select("user_id").eq("organization_id", orgId);
    const ids = new Set((members ?? []).map((m) => m.user_id));
    allowed = allowed.filter((u) => ids.has(u.id));
  }
  const rows = allowed.filter((u) => u.id !== actor).map((u) => ({ project_id: projectId, user_id: u.id, role: "member" as const, added_by: actor }));
  if (rows.length) check(await supabase.from("project_members").upsert(rows, { onConflict: "project_id,user_id" }));
  const found = new Set(allowed.map((u) => u.email.toLowerCase()));
  return emails.filter((e) => !found.has(e.toLowerCase()));
}

export async function addProjectMember(projectId: string, email: string, role: "manager" | "member" | "viewer") {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    const { data: p } = await s.supabase.from("projects").select("organization_id").eq("id", projectId).single();
    const missing = await addMembersByEmail(s.supabase, projectId, p?.organization_id ?? null, [z.string().email().parse(email)], s.user.id);
    if (missing.length) throw new ActionError(p?.organization_id ? "No member of this organization uses that email. Invite them to the organization first." : "No SolveFlow account uses that email.");
    const { data: prof } = await createAdminClient().from("profiles").select("id").eq("email", email.toLowerCase()).single();
    if (prof) check(await s.supabase.from("project_members").update({ role }).eq("project_id", projectId).eq("user_id", prof.id));
    await logActivity(s.supabase, s.user.id, projectId, "member.added", { email, role });
    revalidatePath(`/app/projects/${projectId}`);
  });
}

export async function updateProjectMemberRole(projectId: string, userId: string, role: "manager" | "member" | "viewer") {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    check(await s.supabase.from("project_members").update({ role }).eq("project_id", projectId).eq("user_id", uuid.parse(userId)));
    revalidatePath(`/app/projects/${projectId}`);
  });
}

export async function removeProjectMember(projectId: string, userId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    check(await s.supabase.from("project_members").delete().eq("project_id", projectId).eq("user_id", uuid.parse(userId)));
    await logActivity(s.supabase, s.user.id, projectId, "member.removed", { user_id: userId });
    revalidatePath(`/app/projects/${projectId}`);
  });
}

const projectUpdate = z.object({
  name: z.string().trim().min(2).max(200), description: z.string().max(5000), category: z.string().max(100),
  priority: z.enum(["low", "medium", "high", "critical"]), status: z.enum(["draft", "active", "pending_approval", "completed", "archived"]),
  start_date: z.string().nullable(), target_date: z.string().nullable(), budget: z.coerce.number().nullable(), department_id: z.string().uuid().nullable(),
}).partial();

export async function updateProject(projectId: string, patch: z.infer<typeof projectUpdate>) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    const data = projectUpdate.parse(patch);
    check(await s.supabase.from("projects").update(data).eq("id", projectId));
    if (data.status) await logActivity(s.supabase, s.user.id, projectId, "project.status_changed", { status: data.status });
    revalidatePath(`/app/projects/${projectId}`);
    revalidatePath("/app");
  });
}

export async function deleteProject(projectId: string) {
  const res = await run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    const admin = createAdminClient();
    const { data: files } = await s.supabase.from("data_sources").select("file_path").eq("project_id", projectId).not("file_path", "is", null);
    check(await s.supabase.from("projects").delete().eq("id", projectId));
    const paths = (files ?? []).map((f) => f.file_path as string);
    if (paths.length) await admin.storage.from("evidence").remove(paths);
  });
  if (res.ok) redirect("/app/projects");
  return res;
}

/** Auto-save target for Stage I. */
export async function saveProblemDefinition(projectId: string, patch: z.infer<typeof problemDefinitionSchema>) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const data = problemDefinitionSchema.parse(patch);
    check(await s.supabase.from("problem_definitions").update({ ...data, updated_by: s.user.id }).eq("project_id", projectId));
    await touchStage(s.supabase, projectId, 1, s.user.id);
  });
}

async function touchStage(supabase: Awaited<ReturnType<typeof authed>>["supabase"], projectId: string, stage: number, userId: string) {
  await supabase.from("stage_records").update({ status: "in_progress", updated_by: userId }).eq("project_id", projectId).eq("stage", stage).eq("status", "not_started");
}

/** Merge-save free-form stage data (checklists, notes, feedback, deviations…). */
export async function saveStageData(projectId: string, stage: number, patch: Record<string, unknown>) {
  return run(async () => {
    if (!isStage(stage)) throw new ActionError("Invalid stage");
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    if (JSON.stringify(patch).length > 200_000) throw new ActionError("Too much data in one save.");
    const { data: cur } = await s.supabase.from("stage_records").select("data, status").eq("project_id", projectId).eq("stage", stage).single();
    check(await s.supabase.from("stage_records").update({
      data: { ...(cur?.data ?? {}), ...patch }, updated_by: s.user.id, status: cur?.status === "not_started" ? "in_progress" : cur?.status,
    }).eq("project_id", projectId).eq("stage", stage));
  });
}

export async function requestStageApproval(projectId: string, stage: number, note: string) {
  return run(async () => {
    if (!isStage(stage)) throw new ActionError("Invalid stage");
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const { data: access } = await s.supabase.rpc("project_access", { p_project: projectId });
    const { data: p } = await s.supabase.from("projects").select("organization_id, current_stage").eq("id", projectId).single();
    if (!p) throw new ActionError("Project not found");
    const requireApproval = p.organization_id ? await orgRequiresApproval(s.supabase, p.organization_id) : false;

    if (access === "manage" && !requireApproval) {
      // Managers of projects without an approval workflow complete stages directly.
      check(await s.supabase.from("stage_records").update({ status: "approved", completed_at: new Date().toISOString(), updated_by: s.user.id }).eq("project_id", projectId).eq("stage", stage));
      await logActivity(s.supabase, s.user.id, projectId, "stage.completed", { stage });
    } else {
      check(await s.supabase.from("stage_approvals").insert({ project_id: projectId, stage, requested_by: s.user.id, note: note.slice(0, 2000) }));
      check(await s.supabase.from("stage_records").update({ status: "awaiting_approval" }).eq("project_id", projectId).eq("stage", stage));
      await logActivity(s.supabase, s.user.id, projectId, "stage.approval_requested", { stage });
    }
    revalidatePath(`/app/projects/${projectId}`);
  });
}

async function orgRequiresApproval(supabase: Awaited<ReturnType<typeof authed>>["supabase"], orgId: string) {
  const { data } = await supabase.from("organizations").select("settings").eq("id", orgId).single();
  return (data?.settings as { require_stage_approval?: boolean } | null)?.require_stage_approval !== false;
}

export async function decideStageApproval(approvalId: string, decision: "approved" | "rejected", note: string) {
  return run(async () => {
    const s = await authed();
    const ap = must(await s.supabase.from("stage_approvals").select("id, project_id, stage, status").eq("id", uuid.parse(approvalId)).single());
    await requireProjectAccess(ap.project_id, "manage");
    if (ap.status !== "pending") throw new ActionError("This approval has already been decided.");
    check(await s.supabase.from("stage_approvals").update({ status: decision, decided_by: s.user.id, decided_at: new Date().toISOString(), note: note.slice(0, 2000) }).eq("id", ap.id));
    check(await s.supabase.from("stage_records").update(decision === "approved"
      ? { status: "approved", completed_at: new Date().toISOString() } : { status: "in_progress" }).eq("project_id", ap.project_id).eq("stage", ap.stage));
    await logActivity(s.supabase, s.user.id, ap.project_id, `stage.${decision}`, { stage: ap.stage });
    revalidatePath(`/app/projects/${ap.project_id}`);
    revalidatePath("/app");
  });
}

export async function advanceStage(projectId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    const p = must(await s.supabase.from("projects").select("current_stage").eq("id", projectId).single());
    const { data: rec } = await s.supabase.from("stage_records").select("status").eq("project_id", projectId).eq("stage", p.current_stage).single();
    if (rec?.status !== "approved") throw new ActionError("Complete and approve the current stage before moving on.");
    if (p.current_stage >= 8) {
      check(await s.supabase.from("projects").update({ status: "completed" }).eq("id", projectId));
      await logActivity(s.supabase, s.user.id, projectId, "project.completed");
    } else {
      check(await s.supabase.from("projects").update({ current_stage: p.current_stage + 1 }).eq("id", projectId));
      await s.supabase.from("stage_records").update({ status: "in_progress" }).eq("project_id", projectId).eq("stage", p.current_stage + 1).eq("status", "not_started");
      await logActivity(s.supabase, s.user.id, projectId, "stage.advanced", { to: p.current_stage + 1 });
    }
    revalidatePath(`/app/projects/${projectId}`);
  });
}

export async function reopenStage(projectId: string, stage: number) {
  return run(async () => {
    if (!isStage(stage)) throw new ActionError("Invalid stage");
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    check(await s.supabase.from("stage_records").update({ status: "in_progress", completed_at: null }).eq("project_id", projectId).eq("stage", stage));
    await logActivity(s.supabase, s.user.id, projectId, "stage.reopened", { stage });
    revalidatePath(`/app/projects/${projectId}`);
  });
}

export async function addComment(projectId: string, stage: number | null, body: string, mentions: string[]) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "view");
    const clean = z.string().trim().min(1).max(5000).parse(body);
    check(await s.supabase.from("comments").insert({ project_id: projectId, stage: stage && isStage(stage) ? stage : null, body: clean, author_id: s.user.id, mentions: z.array(uuid).max(20).parse(mentions) }));
    revalidatePath(`/app/projects/${projectId}`);
  });
}

export async function deleteComment(commentId: string, projectId: string) {
  return run(async () => {
    const s = await authed();
    check(await s.supabase.from("comments").delete().eq("id", uuid.parse(commentId)).eq("author_id", s.user.id));
    revalidatePath(`/app/projects/${projectId}`);
  });
}
