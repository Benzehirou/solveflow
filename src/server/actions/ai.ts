"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run, requireProjectAccess, logActivity, ActionError } from "@/lib/actions";
import { STAGE_PROPOSALS } from "@/lib/ai/schemas";
import { schedule } from "@/lib/planning/schedule";
import { DEFAULT_CRITERIA } from "@/lib/decision/matrix";

const uuid = z.string().uuid();

/**
 * Human-in-the-loop: AI proposals are stored as pending recommendations and only written to
 * project records when a user with edit rights explicitly applies them (optionally a subset).
 * Nothing here can approve a stage or a decision.
 */
export async function applyRecommendation(recId: string, selected?: number[]) {
  return run(async () => {
    const s = await authed();
    const rec = must(await s.supabase.from("ai_recommendations").select("*").eq("id", uuid.parse(recId)).single());
    await requireProjectAccess(rec.project_id, "edit");
    if (rec.status !== "pending") throw new ActionError("This suggestion was already handled.");
    const schema = STAGE_PROPOSALS[rec.stage as keyof typeof STAGE_PROPOSALS];
    const parsed = schema.safeParse(rec.payload);
    if (!parsed.success) throw new ActionError("This suggestion is no longer valid.");
    const p = parsed.data;
    const pick = <T,>(arr: T[]) => (selected && selected.length ? arr.filter((_, i) => selected.includes(i)) : arr);
    const pid = rec.project_id as string;
    const uid = s.user.id;
    const sb = s.supabase;

    switch (p.kind) {
      case "problem_statement": {
        check(await sb.from("problem_definitions").update({ problem_statement: p.problem_statement, scope: p.scope, objectives: p.objectives, updated_by: uid }).eq("project_id", pid));
        const kp = pick(p.kpis);
        if (kp.length) check(await sb.from("kpis").insert(kp.map((k) => ({ project_id: pid, name: k.name, unit: k.unit, direction: k.direction, created_by: uid }))));
        break;
      }
      case "data_requests": {
        const { data: sr } = await sb.from("stage_records").select("data").eq("project_id", pid).eq("stage", 2).single();
        const checklist = [...((sr?.data?.checklist as unknown[]) ?? []), ...pick(p.requests).map((r) => ({ id: crypto.randomUUID(), title: r.title, why: r.why, method: r.method, done: false }))];
        check(await sb.from("stage_records").update({ data: { ...(sr?.data ?? {}), checklist } }).eq("project_id", pid).eq("stage", 2));
        break;
      }
      case "root_causes": {
        if (p.five_whys) check(await sb.from("analyses").insert({ project_id: pid, kind: "five_whys", title: "AI draft — Five Whys", data: p.five_whys, created_by: uid }));
        if (p.fishbone) check(await sb.from("analyses").insert({ project_id: pid, kind: "fishbone", title: "AI draft — Fishbone", data: p.fishbone, created_by: uid }));
        if (p.pareto_categories.length) check(await sb.from("analyses").insert({ project_id: pid, kind: "pareto", title: "AI suggested Pareto categories (enter real counts)", data: { items: p.pareto_categories.map((c) => ({ label: c, count: null })) }, created_by: uid }));
        const rcs = pick(p.root_causes);
        if (rcs.length) check(await sb.from("root_causes").insert(rcs.map((r) => ({
          project_id: pid, title: r.title, description: r.description, category: r.category,
          // AI can never mark a cause as confirmed; confirmation is a human validation step.
          status: r.status === "confirmed_fact" ? "evidence_supported" : r.status,
          evidence_ids: r.evidence_refs, validation_notes: r.recommended_test ? `Recommended test: ${r.recommended_test}` : "", created_by: uid,
        }))));
        break;
      }
      case "solutions": {
        const sols = pick(p.solutions);
        check(await sb.from("solutions").insert(sols.map((x) => ({
          project_id: pid, title: x.title, category: x.category, explanation: x.explanation, how_it_works: x.how_it_works,
          root_cause_ids: x.root_causes_addressed, expected_benefits: x.expected_benefits, estimated_cost: x.estimated_cost,
          resources: x.resources, difficulty: x.difficulty, expected_time: x.expected_time, risks: x.risks, limitations: x.limitations,
          dependencies: x.dependencies, success_measures: x.success_measures, ai_generated: true, created_by: uid,
        }))));
        break;
      }
      case "scores": {
        let { data: d } = await sb.from("decisions").select("id, status").eq("project_id", pid).maybeSingle();
        if (!d) d = must(await sb.from("decisions").insert({ project_id: pid, owner_id: uid, title: "Solution selection", criteria: DEFAULT_CRITERIA }).select("id, status").single());
        if (d!.status === "approved") throw new ActionError("The decision is already approved.");
        const rows = pick(p.scores).map((x) => ({ decision_id: d!.id, option_id: x.option_id, criterion_key: x.criterion_key, score: x.score, rationale: `AI: ${x.rationale}`.slice(0, 2000), scored_by: uid }));
        if (rows.length) check(await sb.from("solution_scores").upsert(rows));
        const summary = [p.trade_offs.map((t) => `- ${t}`).join("\n"), p.combine_suggestion ? `Combining: ${p.combine_suggestion}` : ""].filter(Boolean).join("\n");
        check(await sb.from("decisions").update({ ai_recommendation: summary || null }).eq("id", d!.id));
        break;
      }
      case "plan": {
        const proj = must(await sb.from("projects").select("start_date").eq("id", pid).single());
        const start = proj.start_date && proj.start_date > new Date().toISOString().slice(0, 10) ? proj.start_date : new Date().toISOString().slice(0, 10);
        const tasks = pick(p.tasks);
        const refs = new Set(tasks.map((t) => t.ref));
        const sched = schedule(tasks.map((t) => ({ ...t, depends_on: t.depends_on.filter((d) => refs.has(d)) })), start);
        const { data: maxOrder } = await sb.from("implementation_tasks").select("sort_order").eq("project_id", pid).order("sort_order", { ascending: false }).limit(1).maybeSingle();
        const base = (maxOrder?.sort_order ?? 0) + 1;
        const inserted = must(await sb.from("implementation_tasks").insert(tasks.map((t, i) => ({
          project_id: pid, title: t.title, description: `${t.description}\nSuggested role: ${t.suggested_role}`.trim(), is_milestone: t.is_milestone,
          expected_outcome: t.expected_outcome, start_date: sched[i].start, due_date: sched[i].end, sort_order: base + i, created_by: uid,
        }))).select("id"));
        const idByRef = new Map(tasks.map((t, i) => [t.ref, inserted[i].id]));
        const deps = tasks.flatMap((t) => t.depends_on.filter((d) => idByRef.has(d) && d !== t.ref).map((d) => ({ project_id: pid, task_id: idByRef.get(t.ref)!, depends_on_id: idByRef.get(d)! })));
        if (deps.length) check(await sb.from("task_dependencies").insert(deps));
        {
          if (p.risks.length) check(await sb.from("risks").insert(p.risks.map((r) => ({ project_id: pid, title: r.title, likelihood: r.likelihood, impact: r.impact, mitigation: r.mitigation, contingency: r.contingency, created_by: uid }))));
          if (p.kpis.length) {
            const { data: existing } = await sb.from("kpis").select("name").eq("project_id", pid);
            const names = new Set((existing ?? []).map((k) => k.name.toLowerCase()));
            const fresh = p.kpis.filter((k) => !names.has(k.name.toLowerCase()));
            if (fresh.length) check(await sb.from("kpis").insert(fresh.map((k) => ({ project_id: pid, name: k.name, unit: k.unit, direction: k.direction, created_by: uid }))));
          }
          const { data: sr } = await sb.from("stage_records").select("data").eq("project_id", pid).eq("stage", 6).single();
          await sb.from("stage_records").update({ data: { ...(sr?.data ?? {}), timeline_assumptions: p.timeline_assumptions } }).eq("project_id", pid).eq("stage", 6);
        }
        break;
      }
      case "assessment":
      case "improvements": {
        const stage = p.kind === "assessment" ? 7 : 8;
        const { data: sr } = await sb.from("stage_records").select("data").eq("project_id", pid).eq("stage", stage).single();
        check(await sb.from("stage_records").update({ data: { ...(sr?.data ?? {}), [p.kind === "assessment" ? "ai_assessment" : "ai_improvements"]: { ...p, saved_at: new Date().toISOString() } } }).eq("project_id", pid).eq("stage", stage));
        break;
      }
    }

    check(await sb.from("ai_recommendations").update({ status: "applied", decided_by: uid, decided_at: new Date().toISOString() }).eq("id", rec.id));
    await logActivity(sb, uid, pid, "ai.recommendation_applied", { kind: rec.kind, stage: rec.stage });
    revalidatePath(`/app/projects/${pid}`);
  });
}

export async function dismissRecommendation(recId: string) {
  return run(async () => {
    const s = await authed();
    const rec = must(await s.supabase.from("ai_recommendations").select("id, project_id").eq("id", uuid.parse(recId)).single());
    await requireProjectAccess(rec.project_id, "edit");
    check(await s.supabase.from("ai_recommendations").update({ status: "dismissed", decided_by: s.user.id, decided_at: new Date().toISOString() }).eq("id", rec.id));
    revalidatePath(`/app/projects/${rec.project_id}`);
  });
}
