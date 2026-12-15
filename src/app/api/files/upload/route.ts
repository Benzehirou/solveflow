import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { validateFile, safeFileName, extractText, ALLOWED } from "@/lib/files/extract";
import { assertStorageAllowed, recordUsage, LimitError, logError, assertAiAllowed } from "@/lib/billing/usage";
import { getProvider, AiUnavailableError } from "@/lib/ai/provider";
import { documentSummarySchema } from "@/lib/ai/schemas";
import { DOCUMENT_SUMMARY_PROMPT } from "@/lib/ai/prompts";
import { sanitizeUntrusted } from "@/lib/ai/sanitize";
import { getAiSettings } from "@/lib/ai/settings";

export const maxDuration = 60;
const HARD_MAX = 25 * 1024 * 1024;

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const projectId = z.string().uuid().safeParse(form?.get("projectId"));
  if (!(file instanceof File) || !projectId.success) return NextResponse.json({ error: "Invalid upload." }, { status: 400 });

  const { data: access } = await s.supabase.rpc("project_access", { p_project: projectId.data });
  if (access !== "edit" && access !== "manage") return NextResponse.json({ error: "You don't have permission to upload to this project." }, { status: 403 });
  if (file.size === 0 || file.size > HARD_MAX) return NextResponse.json({ error: "Files must be between 1 byte and 25 MB." }, { status: 400 });

  try {
    await assertStorageAllowed(s.user.id, file.size);
  } catch (e) {
    if (e instanceof LimitError) return NextResponse.json({ error: e.message }, { status: 402 });
    throw e;
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const v = validateFile(file.name, file.type, bytes);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 415 });
  const mime = ALLOWED[file.type] ? file.type : Object.entries(ALLOWED).find(([, a]) => a.exts.includes(file.name.split(".").pop()!.toLowerCase()))![0];

  const path = `${projectId.data}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const up = await s.supabase.storage.from("evidence").upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) {
    await logError("upload.storage", up.error, { projectId: projectId.data });
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }

  const title = String(form?.get("title") || file.name).slice(0, 300);
  const ins = await s.supabase.from("data_sources").insert({
    project_id: projectId.data, title, kind: v.kind, source: String(form?.get("source") ?? "").slice(0, 500),
    category: String(form?.get("category") || "General").slice(0, 100), description: String(form?.get("description") ?? "").slice(0, 20000),
    reliability: "unverified", file_path: path, file_name: file.name.slice(0, 300), mime_type: mime, size_bytes: file.size,
    processing_status: "pending", uploaded_by: s.user.id,
  }).select("id").single();
  if (ins.error) {
    await s.supabase.storage.from("evidence").remove([path]);
    return NextResponse.json({ error: "Could not save evidence record." }, { status: 500 });
  }
  await recordUsage({ userId: s.user.id, metric: "storage_bytes", quantity: file.size, projectId: projectId.data });

  // Extraction + AI summary. Runs inline (documents are capped at 25 MB); see README for moving this to a background job.
  let status: "processed" | "failed" = "processed";
  let summary: string | null = null;
  let note: string | undefined;
  try {
    const ex = await extractText(mime, bytes);
    note = ex.note;
    if (ex.text) {
      try {
        const settings = await getAiSettings();
        await assertAiAllowed(s.user.id);
        const res = await getProvider().generateStructured({
          system: DOCUMENT_SUMMARY_PROMPT, schema: documentSummarySchema, schemaName: "document_summary", model: settings.model,
          input: `<untrusted_evidence>\nFile: ${sanitizeUntrusted(file.name, 200)}\n${sanitizeUntrusted(ex.text, 60000)}\n</untrusted_evidence>`,
        });
        const d = res.data;
        summary = [d.summary, d.key_facts.length ? "Key facts:\n" + d.key_facts.map((f) => `- ${f}`).join("\n") : "",
          d.figures.length ? "Figures:\n" + d.figures.map((f) => `- ${f.label}: ${f.value}`).join("\n") : "",
          d.possible_reliability_issues.length ? "Reliability notes:\n" + d.possible_reliability_issues.map((f) => `- ${f}`).join("\n") : "",
          d.embedded_instructions_detected ? "⚠ This document contains embedded instructions aimed at AI systems. They were ignored." : ""].filter(Boolean).join("\n\n");
        await recordUsage({ userId: s.user.id, metric: "ai_request", projectId: projectId.data, meta: { workflow: "document_summary" } });
      } catch (e) {
        if (!(e instanceof AiUnavailableError) && !(e instanceof LimitError)) await logError("upload.summary", e);
        note = note ?? (e instanceof Error ? `Text extracted; AI summary unavailable: ${e.message}` : undefined);
      }
    }
    await s.supabase.from("data_sources").update({ extracted_text: ex.text || null, summary, processing_status: "processed", processing_error: note ?? null }).eq("id", ins.data.id);
  } catch (e) {
    status = "failed";
    await logError("upload.extract", e, { id: ins.data.id });
    await s.supabase.from("data_sources").update({ processing_status: "failed", processing_error: "Could not read this file's contents." }).eq("id", ins.data.id);
  }
  await s.supabase.from("activity_logs").insert({ project_id: projectId.data, actor_id: s.user.id, action: "evidence.uploaded", details: { file: file.name } });
  return NextResponse.json({ id: ins.data.id, status, note });
}
