"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run, requireProjectAccess, logActivity, ActionError } from "@/lib/actions";
import { criteriaSchema } from "@/lib/validation/project";
import { validateCriteria, computeMatrix, DEFAULT_CRITERIA, type Criterion } from "@/lib/decision/matrix";
import { getProvider } from "@/lib/ai/provider";
import { DECISION_ADVICE_PROMPT } from "@/lib/ai/prompts";
import { sanitizeUntrusted } from "@/lib/ai/sanitize";
import { assertAiAllowed, recordUsage } from "@/lib/billing/usage";
import { getAiSettings } from "@/lib/ai/settings";

const uuid = z.string().uuid();

export async function ensureProjectDecision(projectId: string) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "edit");
    const existing = await s.supabase.from("decisions").select("id").eq("project_id", projectId).maybeSingle();
    if (existing.data) return existing.data;
    const p = must(await s.supabase.from("projects").select("name, organization_id, template_id, templates(content)").eq("id", projectId).single());
    const tplCriteria = (p as unknown as { templates?: { content?: { criteria?: Criterion[] } } }).templates?.content?.criteria;
    const row = must(await s.supabase.from("decisions").insert({
      project_id: projectId, organization_id: p.organization_id, owner_id: s.user.id, title: `Solution selection — ${p.name}`,
      criteria: tplCriteria?.length ? tplCriteria : DEFAULT_CRITERIA,
    }).select("id").single());
    revalidatePath(`/app/projects/${projectId}`);
    return row;
  });
}

async function loadDecisionForWrite(decisionId: string) {
  const s = await authed();
  const d = must(await s.supabase.from("decisions").select("*").eq("id", uuid.parse(decisionId)).single());
  if (d.project_id) await requireProjectAccess(d.project_id, "edit");
  else if (d.owner_id !== s.user.id) {
    const { data: role } = await s.supabase.rpc("org_role_of", { p_org: d.organization_id });
    if (role !== "org_admin") throw new ActionError("You don't have permission to edit this decision.");
  }
  if (d.status === "approved") throw new ActionError("This decision is approved and locked. Reopen it to make changes.");
  return { s, d };
}
const revalidateDecision = (d: { id: string; project_id: string | null }) => {
  if (d.project_id) revalidatePath(`/app/projects/${d.project_id}`);
  revalidatePath(`/app/decisions/${d.id}`);
  revalidatePath("/app/decisions");
};

export async function saveCriteria(decisionId: string, criteria: Criterion[]) {
  return run(async () => {
    const { s, d } = await loadDecisionForWrite(decisionId);
    const parsed = criteriaSchema.parse(criteria);
    const err = validateCriteria(parsed);
    if (err) throw new ActionError(err);
    check(await s.supabase.from("decisions").update({ criteria: parsed }).eq("id", d.id));
    const keys = parsed.map((c) => c.key);
    await s.supabase.from("solution_scores").delete().eq("decision_id", d.id).not("criterion_key", "in", `(${keys.map((k) => `"${k}"`).join(",")})`);
    revalidateDecision(d);
  });
}

export async function saveScore(decisionId: string, optionId: string, criterionKey: string, score: number, rationale = "") {
  return run(async () => {
    const { s, d } = await loadDecisionForWrite(decisionId);
    const sc = z.number().int().min(1).max(5).parse(score);
    if (!(d.criteria as Criterion[]).some((c) => c.key === criterionKey)) throw new ActionError("Unknown criterion");
    check(await s.supabase.from("solution_scores").upsert({ decision_id: d.id, option_id: z.string().min(1).max(64).parse(optionId), criterion_key: criterionKey, score: sc, rationale: rationale.slice(0, 2000), scored_by: s.user.id }));
    revalidateDecision(d);
  });
}

const decisionPatch = z.object({
  title: z.string().trim().min(1).max(300), context: z.string().max(10000), assumptions: z.string().max(10000), justification: z.string().max(10000),
  options: z.array(z.object({ id: z.string().min(1).max(64), title: z.string().trim().min(1).max(300), description: z.string().max(5000).default(""),
    cost: z.string().max(300).default(""), benefits: z.string().max(3000).default(""), risks: z.string().max(3000).default(""),
    pros: z.string().max(3000).default(""), cons: z.string().max(3000).default(""), expected_outcome: z.string().max(3000).default("") })).max(15),
  stakeholder_opinions: z.array(z.object({ name: z.string().max(200), role: z.string().max(200).default(""), stance: z.enum(["support", "neutral", "oppose"]), opinion: z.string().max(3000) })).max(30),
  scenarios: z.array(z.object({ name: z.string().max(200), description: z.string().max(3000), best_option_id: z.string().max(64).nullable().default(null) })).max(10),
}).partial();

export async function updateDecision(decisionId: string, patch: z.infer<typeof decisionPatch>) {
  return run(async () => {
    const { s, d } = await loadDecisionForWrite(decisionId);
    check(await s.supabase.from("decisions").update(decisionPatch.parse(patch)).eq("id", d.id));
    revalidateDecision(d);
  });
}

export async function createDecision(title: string, organizationId: string | null) {
  return run(async () => {
    const s = await authed();
    if (organizationId && !s.memberships.some((m) => m.organization_id === organizationId)) throw new ActionError("Not a member of that organization");
    return must(await s.supabase.from("decisions").insert({ owner_id: s.user.id, organization_id: organizationId, title: z.string().trim().min(2).max(300).parse(title), criteria: DEFAULT_CRITERIA }).select("id").single());
  });
}

/** Human approval of the final decision. The database trigger re-checks the approver's authority. */
export async function approveDecision(decisionId: string, optionId: string, justification: string) {
  return run(async () => {
    const s = await authed();
    const d = must(await s.supabase.from("decisions").select("*").eq("id", uuid.parse(decisionId)).single());
    if (d.project_id) await requireProjectAccess(d.project_id, "manage");
    if (justification.trim().length < 10) throw new ActionError("Please document why this option was chosen (at least a sentence).");
    check(await s.supabase.from("decisions").update({ selected_option_id: optionId, justification: justification.slice(0, 10000), status: "approved" }).eq("id", d.id));
    if (d.project_id) {
      await s.supabase.from("solutions").update({ status: "proposed" }).eq("project_id", d.project_id).eq("status", "selected");
      check(await s.supabase.from("solutions").update({ status: "selected" }).eq("project_id", d.project_id).eq("id", optionId));
      await s.supabase.from("stage_records").update({ status: "approved", completed_at: new Date().toISOString() }).eq("project_id", d.project_id).eq("stage", 5);
      await logActivity(s.supabase, s.user.id, d.project_id, "decision.approved", { option_id: optionId });
    }
    revalidateDecision(d);
  });
}

export async function reopenDecision(decisionId: string) {
  return run(async () => {
    const s = await authed();
    const d = must(await s.supabase.from("decisions").select("id, project_id, owner_id").eq("id", uuid.parse(decisionId)).single());
    if (d.project_id) await requireProjectAccess(d.project_id, "manage");
    else if (d.owner_id !== s.user.id) throw new ActionError("Only the owner can reopen this decision.");
    check(await s.supabase.from("decisions").update({ status: "pending", approved_by: null, approved_at: null }).eq("id", d.id));
    if (d.project_id) {
      await s.supabase.from("stage_records").update({ status: "in_progress", completed_at: null }).eq("project_id", d.project_id).eq("stage", 5);
      await logActivity(s.supabase, s.user.id, d.project_id, "decision.reopened");
    }
    revalidateDecision(d);
  });
}

const adviceSchema = z.object({
  advice: z.string(), strongest_options: z.array(z.string()), trade_offs: z.array(z.string()),
  uncertainties: z.array(z.string()), risks: z.array(z.string()), combine_suggestion: z.string().nullable(),
});

/** AI explanation of trade-offs for a standalone decision. Advisory only. */
export async function adviseDecision(decisionId: string) {
  return run(async () => {
    const { s, d } = await loadDecisionForWrite(decisionId);
    const settings = await getAiSettings();
    await assertAiAllowed(s.user.id);
    const { data: scores } = await s.supabase.from("solution_scores").select("option_id, criterion_key, score").eq("decision_id", d.id);
    const options = (d.options ?? []) as { id: string; title: string; description: string; cost: string; benefits: string; risks: string; pros: string; cons: string }[];
    const ranking = computeMatrix(d.criteria, options, scores ?? []);
    const input = `<user_message>
Decision: ${sanitizeUntrusted(d.title, 300)}
Context: ${sanitizeUntrusted(d.context, 3000)}
Assumptions: ${sanitizeUntrusted(d.assumptions, 2000)}
Criteria: ${(d.criteria as Criterion[]).map((c) => `${c.label} (${c.weight}%)`).join(", ")}
Options:
${options.map((o) => `- ${sanitizeUntrusted(o.title, 200)}: ${sanitizeUntrusted(o.description, 800)} | cost ${sanitizeUntrusted(o.cost, 200)} | benefits ${sanitizeUntrusted(o.benefits, 500)} | risks ${sanitizeUntrusted(o.risks, 500)}`).join("\n")}
Weighted ranking (1–5 scale): ${ranking.map((r) => `${r.title}=${r.total}${r.complete ? "" : " (incomplete scores)"}`).join("; ")}
Stakeholder opinions: ${sanitizeUntrusted(JSON.stringify(d.stakeholder_opinions), 2000)}
</user_message>`;
    const res = await getProvider().generateStructured({ system: DECISION_ADVICE_PROMPT, input, schema: adviceSchema, schemaName: "decision_advice", model: settings.model });
    const text = [res.data.advice, res.data.trade_offs.length ? `\n**Trade-offs**\n${res.data.trade_offs.map((t) => `- ${t}`).join("\n")}` : "",
      res.data.uncertainties.length ? `\n**Uncertainty**\n${res.data.uncertainties.map((t) => `- ${t}`).join("\n")}` : "",
      res.data.risks.length ? `\n**Risks**\n${res.data.risks.map((t) => `- ${t}`).join("\n")}` : "",
      res.data.combine_suggestion ? `\n**Combining options:** ${res.data.combine_suggestion}` : "",
      "\n_This is advisory. The final decision must be approved by an authorized person._"].join("\n");
    check(await s.supabase.from("decisions").update({ ai_recommendation: text }).eq("id", d.id));
    await recordUsage({ userId: s.user.id, metric: "ai_request", meta: { workflow: "decision_support" } });
    revalidateDecision(d);
    return { text };
  });
}
