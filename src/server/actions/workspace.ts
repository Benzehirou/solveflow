"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run, requireProjectAccess, logActivity, ActionError } from "@/lib/actions";
import {
  evidenceSchema, rootCauseSchema, solutionSchema, taskSchema, riskSchema, kpiSchema, measurementSchema,
  testResultSchema, reviewSchema, findingStatusSchema,
} from "@/lib/validation/project";
import { createAdminClient } from "@/lib/supabase/admin";
import { wouldCreateCycle } from "@/lib/planning/schedule";

const uuid = z.string().uuid();
const path = (projectId: string) => `/app/projects/${projectId}`;

// Generic CRUD for project-scoped tables. Every write passes requireProjectAccess AND RLS.
const TABLES = {
  data_sources: { schema: evidenceSchema, owner: "uploaded_by" },
  root_causes: { schema: rootCauseSchema, owner: "created_by" },
  solutions: { schema: solutionSchema, owner: "created_by" },
  implementation_tasks: { schema: taskSchema, owner: "created_by" },
  risks: { schema: riskSchema, owner: "created_by" },
  kpis: { schema: kpiSchema, owner: "created_by" },
  kpi_measurements: { schema: measurementSchema, owner: "recorded_by" },
  test_results: { schema: testResultSchema, owner: "recorded_by" },
  improvement_reviews: { schema: reviewSchema, owner: "reviewed_by" },
} as const;
type Table = keyof typeof TABLES;

export async function upsertItem(table: Table, projectId: string, id: string | null, values: Record<string, unknown>) {
  return run(async () => {
    const cfg = TABLES[table];
    if (!cfg) throw new ActionError("Unknown item type");
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const data = (cfg.schema as z.ZodType).parse(values) as Record<string, unknown>;
    let row: { id: string };
    if (id) {
      row = must(await s.supabase.from(table).update(data).eq("id", uuid.parse(id)).eq("project_id", projectId).select("id").single());
    } else {
      row = must(await s.supabase.from(table).insert({ ...data, project_id: projectId, [cfg.owner]: s.user.id }).select("id").single());
      await logActivity(s.supabase, s.user.id, projectId, `${table}.created`, { id: row.id, title: (data.title ?? data.name ?? "") as string });
    }
    revalidatePath(path(projectId));
    return row;
  });
}

export async function deleteItem(table: Table | "data_findings" | "analyses", projectId: string, id: string) {
  return run(async () => {
    if (!(table in TABLES) && table !== "data_findings" && table !== "analyses") throw new ActionError("Unknown item type");
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    if (table === "data_sources") {
      const { data: ev } = await s.supabase.from("data_sources").select("file_path").eq("id", id).eq("project_id", projectId).single();
      if (ev?.file_path) await s.supabase.storage.from("evidence").remove([ev.file_path]);
      if (ev?.file_path) {
        const { data: size } = await s.supabase.from("data_sources").select("size_bytes").eq("id", id).single();
        if (size?.size_bytes) await createAdminClient().from("usage_records").insert({ user_id: s.user.id, metric: "storage_bytes", quantity: -Number(size.size_bytes), project_id: projectId });
      }
    }
    check(await s.supabase.from(table).delete().eq("id", uuid.parse(id)).eq("project_id", projectId));
    await logActivity(s.supabase, s.user.id, projectId, `${table}.deleted`, { id });
    revalidatePath(path(projectId));
  });
}

export async function addFinding(projectId: string, statement: string, status: string, evidenceIds: string[]) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    check(await s.supabase.from("data_findings").insert({
      project_id: projectId, statement: z.string().trim().min(1).max(3000).parse(statement), status: findingStatusSchema.parse(status),
      evidence_ids: z.array(uuid).parse(evidenceIds), created_by: s.user.id,
    }));
    revalidatePath(path(projectId));
  });
}

const analysisKind = z.enum(["five_whys", "fishbone", "pareto", "swot", "process_map", "gap", "comparative", "trend"]);
export async function saveAnalysis(projectId: string, id: string | null, kind: string, title: string, data: unknown) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const payload = { kind: analysisKind.parse(kind), title: z.string().max(300).parse(title), data: z.record(z.string(), z.unknown()).parse(data) };
    if (JSON.stringify(payload.data).length > 100_000) throw new ActionError("Diagram is too large.");
    const row = id
      ? must(await s.supabase.from("analyses").update(payload).eq("id", uuid.parse(id)).eq("project_id", projectId).select("id").single())
      : must(await s.supabase.from("analyses").insert({ ...payload, project_id: projectId, created_by: s.user.id }).select("id").single());
    revalidatePath(path(projectId));
    return row;
  });
}

export async function setSolutionStatus(projectId: string, id: string, status: "proposed" | "favorite" | "rejected") {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    check(await s.supabase.from("solutions").update({ status: z.enum(["proposed", "favorite", "rejected"]).parse(status) }).eq("id", uuid.parse(id)).eq("project_id", projectId).neq("status", "selected"));
    revalidatePath(path(projectId));
  });
}

export async function combineSolutions(projectId: string, ids: string[], title: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const list = must(await s.supabase.from("solutions").select("*").eq("project_id", projectId).in("id", z.array(uuid).min(2).parse(ids)));
    if (list.length < 2) throw new ActionError("Select at least two solutions to combine.");
    const join = (k: string) => list.map((x) => `• ${x.title}: ${(x as Record<string, string>)[k] || "—"}`).join("\n");
    check(await s.supabase.from("solutions").insert({
      project_id: projectId, title: z.string().trim().min(1).max(300).parse(title), category: "Combined solution",
      explanation: join("explanation"), how_it_works: join("how_it_works"), expected_benefits: join("expected_benefits"),
      estimated_cost: join("estimated_cost"), resources: join("resources"), risks: join("risks"), limitations: join("limitations"),
      dependencies: join("dependencies"), success_measures: join("success_measures"),
      difficulty: list.some((x) => x.difficulty === "high") ? "high" : list.some((x) => x.difficulty === "medium") ? "medium" : "low",
      root_cause_ids: [...new Set(list.flatMap((x) => x.root_cause_ids ?? []))], combined_from: list.map((x) => x.id), created_by: s.user.id,
    }));
    revalidatePath(path(projectId));
  });
}

export async function updateTaskStatus(projectId: string, id: string, status: "todo" | "in_progress" | "blocked" | "done") {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const patch: Record<string, unknown> = { status };
    if (status === "done") patch.progress = 100;
    check(await s.supabase.from("implementation_tasks").update(patch).eq("id", uuid.parse(id)).eq("project_id", projectId));
    await logActivity(s.supabase, s.user.id, projectId, "task.status_changed", { id, status });
    revalidatePath(path(projectId));
  });
}

export async function addDependency(projectId: string, taskId: string, dependsOnId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const edges = must(await s.supabase.from("task_dependencies").select("task_id, depends_on_id").eq("project_id", projectId));
    if (wouldCreateCycle(edges, taskId, dependsOnId)) throw new ActionError("That dependency would create a loop.");
    check(await s.supabase.from("task_dependencies").insert({ project_id: projectId, task_id: uuid.parse(taskId), depends_on_id: uuid.parse(dependsOnId) }));
    revalidatePath(path(projectId));
  });
}

export async function removeDependency(projectId: string, taskId: string, dependsOnId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    check(await s.supabase.from("task_dependencies").delete().eq("project_id", projectId).eq("task_id", taskId).eq("depends_on_id", dependsOnId));
    revalidatePath(path(projectId));
  });
}

/** Start another improvement cycle: a new project linked to this one, seeded with the lessons learned. */
export async function startNewCycle(projectId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "manage");
    const p = must(await s.supabase.from("projects").select("*").eq("id", projectId).single());
    const { data: rv } = await s.supabase.from("improvement_reviews").select("opportunities, lessons_learned").eq("project_id", projectId).order("review_date", { ascending: false }).limit(1).maybeSingle();
    const np = must(await s.supabase.from("projects").insert({
      name: `${p.name} — cycle 2`.slice(0, 200), description: `Follow-up improvement cycle of ${p.code}.`, owner_id: s.user.id,
      organization_id: p.organization_id, department_id: p.department_id, category: p.category, priority: p.priority,
      status: "active", parent_project_id: p.id,
    }).select("id").single());
    await s.supabase.from("problem_definitions").update({
      title: `${p.name} — next improvement`, description: rv?.opportunities ?? "", assumptions: rv?.lessons_learned ? `Lessons from previous cycle: ${rv.lessons_learned}` : "",
    }).eq("project_id", np.id);
    await logActivity(s.supabase, s.user.id, projectId, "cycle.started", { new_project_id: np.id });
    return np;
  });
}

export async function messageFeedback(projectId: string, messageId: string, value: 1 | -1) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    check(await s.supabase.from("ai_messages").update({ feedback: value === 1 ? 1 : -1 }).eq("id", uuid.parse(messageId)).eq("project_id", projectId));
  });
}

export async function markNotificationsRead(ids: string[] | "all") {
  return run(async () => {
    const s = await authed();
    let q = s.supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", s.user.id).is("read_at", null);
    if (ids !== "all") q = q.in("id", z.array(uuid).parse(ids));
    check(await q);
    revalidatePath("/app", "layout");
  });
}
