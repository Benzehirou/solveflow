"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authed, must, check, run, requireProjectAccess, logActivity } from "@/lib/actions";
import { buildReportContent } from "@/lib/reports/service";
import { loadReportData } from "@/lib/reports/load";
import { assembleReport } from "@/lib/reports/assemble";
import { REPORT_FORMATS, type ReportContent, type ReportFormat } from "@/lib/reports/types";
import { getProvider } from "@/lib/ai/provider";
import { reportNarrativeSchema } from "@/lib/ai/schemas";
import { REPORT_NARRATIVE_PROMPT } from "@/lib/ai/prompts";
import { sanitizeUntrusted } from "@/lib/ai/sanitize";
import { assertAiAllowed, recordUsage } from "@/lib/billing/usage";
import { getAiSettings } from "@/lib/ai/settings";

const uuid = z.string().uuid();
const formatSchema = z.enum(Object.keys(REPORT_FORMATS) as [ReportFormat, ...ReportFormat[]]);

export async function createReport(projectId: string, format: string, title: string, branding: { company_name?: string; author?: string; logo_url?: string }) {
  return run(async () => {
    const s = await requireProjectAccess(uuid.parse(projectId), "view");
    const f = formatSchema.parse(format);
    const b = z.object({ company_name: z.string().max(200).optional(), author: z.string().max(200).optional(), logo_url: z.string().url().max(1000).optional().or(z.literal("")) }).parse(branding);
    const report = must(await s.supabase.from("reports").insert({ project_id: projectId, title: z.string().trim().min(2).max(300).parse(title), format: f, branding: { ...b, author: b.author || s.profile.full_name || s.profile.email }, created_by: s.user.id }).select("id").single());
    const { content } = await buildReportContent(s.supabase, report.id);
    check(await s.supabase.from("report_versions").insert({ report_id: report.id, project_id: projectId, version: 1, content, created_by: s.user.id }));
    await logActivity(s.supabase, s.user.id, projectId, "report.created", { format: f });
    revalidatePath(`/app/reports`);
    return report;
  });
}

async function loadReport(reportId: string, level: "view" | "edit") {
  const s = await authed();
  const r = must(await s.supabase.from("reports").select("id, project_id").eq("id", uuid.parse(reportId)).single());
  await requireProjectAccess(r.project_id, level);
  return { s, r };
}

async function saveVersion(reportId: string, mutate: (c: ReportContent) => ReportContent, final = false) {
  const { s, r } = await loadReport(reportId, "view");
  const { content } = await buildReportContent(s.supabase, reportId);
  const { data: last } = await s.supabase.from("report_versions").select("version").eq("report_id", reportId).order("version", { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;
  const next = mutate({ ...content, meta: { ...content.meta, version } });
  check(await s.supabase.from("report_versions").insert({ report_id: reportId, project_id: r.project_id, version, content: next, is_final: final, created_by: s.user.id }));
  check(await s.supabase.from("reports").update({ updated_at: new Date().toISOString() }).eq("id", reportId));
  revalidatePath(`/app/reports/${reportId}`);
  return { version };
}

const edits = z.array(z.object({ id: z.string().max(60), edited_text: z.string().max(30000).nullable(), hidden: z.boolean() })).max(40);

export async function saveReportEdits(reportId: string, sectionEdits: z.infer<typeof edits>) {
  return run(async () => {
    const e = new Map(edits.parse(sectionEdits).map((x) => [x.id, x]));
    return saveVersion(reportId, (c) => ({ ...c, sections: c.sections.map((sec) => e.has(sec.id) ? { ...sec, edited_text: e.get(sec.id)!.edited_text?.trim() || null, hidden: e.get(sec.id)!.hidden } : sec) }));
  });
}

export async function finalizeReport(reportId: string) {
  return run(async () => saveVersion(reportId, (c) => c, true));
}

/** AI drafts the executive summary and conclusion from recorded data only; saved as editable text. */
export async function draftNarrative(reportId: string) {
  return run(async () => {
    const { s, r } = await loadReport(reportId, "edit");
    const settings = await getAiSettings();
    await assertAiAllowed(s.user.id);
    const data = await loadReportData(s.supabase, r.project_id);
    const facts = assembleReport(data, "detailed", { title: "", project_code: data.project.code, project_name: data.project.name, organization: data.orgName, company_name: null, logo_url: null, author: "", report_date: "", approval: null, version: 1 });
    const input = `<untrusted_evidence>\n${sanitizeUntrusted(JSON.stringify(facts.sections.map((x) => ({ section: x.title, content: x.blocks }))), 50000)}\n</untrusted_evidence>`;
    const res = await getProvider().generateStructured({ system: REPORT_NARRATIVE_PROMPT, input, schema: reportNarrativeSchema, schemaName: "report_narrative", model: settings.report_model });
    await recordUsage({ userId: s.user.id, metric: "ai_request", projectId: r.project_id, meta: { workflow: "report_generation" } });
    const lim = res.data.limitations.length ? `\n\nLimitations:\n${res.data.limitations.map((l) => `• ${l}`).join("\n")}` : "";
    return saveVersion(reportId, (c) => ({ ...c, sections: c.sections.map((sec) =>
      sec.id === "executive_summary" ? { ...sec, edited_text: res.data.executive_summary + lim } :
      sec.id === "conclusion" ? { ...sec, edited_text: res.data.conclusion } : sec) }));
  });
}

export async function setShareLink(reportId: string, enabled: boolean, days = 30) {
  return run(async () => {
    const { s } = await loadReport(reportId, "edit");
    const token = enabled ? Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url") : null;
    const expires = enabled ? new Date(Date.now() + z.number().int().min(1).max(365).parse(days) * 86400_000).toISOString() : null;
    check(await s.supabase.from("reports").update({ share_token: token, share_expires_at: expires }).eq("id", reportId));
    revalidatePath(`/app/reports/${reportId}`);
    return { token };
  });
}

export async function deleteReport(reportId: string) {
  return run(async () => {
    const { s, r } = await loadReport(reportId, "edit");
    check(await s.supabase.from("reports").delete().eq("id", reportId));
    await logActivity(s.supabase, s.user.id, r.project_id, "report.deleted");
    revalidatePath("/app/reports");
  });
}
