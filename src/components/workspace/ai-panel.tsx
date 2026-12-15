"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Send, Copy, RotateCcw, ThumbsUp, ThumbsDown, FileText, Check, X, AlertTriangle, Lightbulb, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Textarea } from "@/components/ui/primitives";
import { Markdown, useAction, useToast } from "@/components/ui/client";
import { applyRecommendation, dismissRecommendation } from "@/server/actions/ai";
import { messageFeedback } from "@/server/actions/workspace";
import { STAGES } from "@/lib/stages";
import { cn, relTime } from "@/lib/utils";
import type { WorkspaceData, Access, Row } from "./types";

const STARTERS: Record<number, string[]> = {
  1: ["Help me write a measurable problem statement", "What information is missing from my problem description?", "Which KPIs should I track?"],
  2: ["What does the evidence tell us so far?", "What additional data should we collect?", "Is any of our evidence conflicting or unreliable?"],
  3: ["Draft a Five Whys and fishbone from the evidence", "What are the most likely root causes?", "Which conclusions are not yet supported?"],
  4: ["Generate alternative solutions for the root causes", "Suggest quick wins and long-term fixes", "Which solutions could be combined?"],
  5: ["Score the solutions against our criteria", "Explain the trade-offs between the top options", "How certain is this ranking?"],
  6: ["Create an implementation plan for the selected solution", "What risks should we plan for?", "Suggest KPIs with clear measurement"],
  7: ["Have we solved the problem based on the results?", "Compare expected and actual performance", "What corrective actions do you suggest?"],
  8: ["Is the improvement being sustained?", "What should we improve next?", "Should we start another improvement cycle?"],
};

export function AiPanel({ data, stage, access }: { data: WorkspaceData; stage: number; access: Access }) {
  const router = useRouter();
  const toast = useToast();
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [local, setLocal] = React.useState<Row[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const canUse = access !== "view";
  const msgs = [...data.messages.filter((m) => m.stage === stage), ...local.filter((m) => m.stage === stage && !data.messages.some((d) => d.id === m.id))];
  const recs = data.recommendations.filter((r) => r.stage === stage);
  const evTitle = (id: string) => { const i = data.evidence.findIndex((e) => e.id === id); return i >= 0 ? `E-${i + 1} ${data.evidence[i].title}` : null; };

  const [seenStage, setSeenStage] = React.useState(stage);
  if (stage !== seenStage) { setSeenStage(stage); setLocal([]); setError(null); }
  React.useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length, sending]);

  async function send(text: string, regenerate = false) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true); setError(null);
    if (!regenerate) { setLocal((l) => [...l, { id: `tmp-${Date.now()}`, role: "user", content: message, stage, created_at: new Date().toISOString() }]); setInput(""); }
    const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: data.project.id, stage, message, regenerate }) });
    const j = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) { setError(j.error ?? "The AI could not respond."); return; }
    setLocal((l) => [...l, { id: j.messageId, role: "assistant", content: j.structured.reply, structured: j.structured, stage, created_at: j.createdAt }]);
    router.refresh();
  }
  const lastUser = [...msgs].reverse().find((m) => m.role === "user");

  return (
    <div className="flex h-full min-h-[560px] flex-col overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-primary to-secondary text-white"><Sparkles className="size-4" /></span>
          <div><p className="text-sm font-semibold">AI consultant</p><p className="text-[11.5px] text-ink-3">Stage {STAGES[stage - 1].roman} · {STAGES[stage - 1].name}</p></div></div>
        <Badge tone="gray" title="AI suggestions are never applied without your approval">Advisory</Badge>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {recs.length ? <div className="space-y-3">{recs.map((r) => <Recommendation key={r.id} rec={r} data={data} canApply={canUse} />)}</div> : null}
        {!msgs.length ? (
          <div className="rounded-xl bg-subtle p-4 text-[13px] text-ink-2">
            <p className="font-medium text-ink">How can I help with “{STAGES[stage - 1].question}”</p>
            <p className="mt-1 text-ink-3">I use everything saved in this project. I&apos;ll ask questions when information is missing and label anything uncertain.</p>
          </div>
        ) : null}
        {msgs.map((m) => m.role === "user" ? (
          <div key={m.id} className="ml-8 rounded-2xl rounded-tr-md bg-primary px-3.5 py-2.5 text-sm text-white whitespace-pre-wrap">{m.content}</div>
        ) : (
          <AssistantMessage key={m.id} m={m} evTitle={evTitle} projectId={data.project.id} canUse={canUse} onAsk={(q) => setInput(q)} onCopy={() => { navigator.clipboard.writeText(m.content); toast("success", "Copied"); }} />
        ))}
        {sending ? <div className="flex items-center gap-2 text-[13px] text-ink-3"><span className="flex gap-1"><span className="size-1.5 animate-bounce rounded-full bg-primary" /><span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:120ms]" /><span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:240ms]" /></span>Analysing your project…</div> : null}
        {error ? <p className="flex gap-2 rounded-xl bg-warning-50 p-3 text-[13px] text-warning" role="alert"><AlertTriangle className="size-4 shrink-0" />{error}</p> : null}
        <div ref={endRef} />
      </div>

      {canUse ? (
        <div className="border-t border-line p-3">
          {!msgs.length ? <div className="mb-2 flex flex-wrap gap-1.5">{STARTERS[stage].map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-line px-2.5 py-1 text-[12px] text-ink-2 hover:border-primary hover:text-primary">{s}</button>)}</div> : null}
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2">
            <Textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask, describe, or paste information…" rows={2} className="min-h-[44px] resize-none"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} aria-label="Message the AI consultant" maxLength={6000} />
            <Button type="submit" size="icon" loading={sending} disabled={!input.trim()} aria-label="Send"><Send /></Button>
          </form>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-3">
            <span>AI can make mistakes. Check important facts.</span>
            {lastUser ? <button onClick={() => send(lastUser.content, true)} disabled={sending} className="flex items-center gap-1 hover:text-ink"><RotateCcw className="size-3" />Regenerate</button> : null}
          </div>
        </div>
      ) : <p className="border-t border-line p-3 text-center text-[12.5px] text-ink-3">You have view-only access to this project.</p>}
    </div>
  );
}

function AssistantMessage({ m, evTitle, projectId, canUse, onAsk, onCopy }: { m: Row; evTitle: (id: string) => string | null; projectId: string; canUse: boolean; onAsk: (q: string) => void; onCopy: () => void }) {
  const st = m.structured ?? {};
  const [fb, setFb] = React.useState<number | null>(m.feedback ?? null);
  const { exec } = useAction();
  const vote = (v: 1 | -1) => { setFb(v); exec(() => messageFeedback(projectId, m.id, v), { refresh: false }); };
  const conf = st.confidence as string | undefined;
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl rounded-tl-md border border-line bg-subtle/60 px-3.5 py-3">
        <Markdown text={m.content} />
        {st.assumptions?.length ? <Section icon={<Lightbulb className="size-3.5" />} title="Assumptions" items={st.assumptions} /> : null}
        {st.missing_information?.length ? <Section icon={<HelpCircle className="size-3.5" />} title="Missing information" items={st.missing_information} tone="amber" /> : null}
        {st.evidence_refs?.length ? (
          <div className="mt-2 flex flex-wrap gap-1">{(st.evidence_refs as string[]).map((id) => evTitle(id)).filter(Boolean).map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[11px] text-ink-2 ring-1 ring-line"><FileText className="size-3" />{t}</span>)}</div>
        ) : null}
        {st.suggested_actions?.length ? <Section title="Suggested next steps" items={st.suggested_actions} /> : null}
      </div>
      {st.questions?.length && canUse ? <div className="flex flex-wrap gap-1.5">{(st.questions as string[]).map((q) => <button key={q} onClick={() => onAsk(q)} className="rounded-xl border border-line bg-white px-2.5 py-1.5 text-left text-[12px] text-ink-2 hover:border-primary">{q}</button>)}</div> : null}
      <div className="flex items-center gap-2 text-ink-3">
        {conf ? <Badge tone={conf === "high" ? "green" : conf === "medium" ? "blue" : "amber"}>Confidence: {conf}</Badge> : null}
        <span className="text-[11px]">{relTime(m.created_at)}</span>
        <span className="flex-1" />
        <button onClick={onCopy} aria-label="Copy response" className="rounded p-1 hover:bg-muted"><Copy className="size-3.5" /></button>
        {canUse ? <>
          <button onClick={() => vote(1)} aria-label="Helpful" className={cn("rounded p-1 hover:bg-muted", fb === 1 && "text-success")}><ThumbsUp className="size-3.5" /></button>
          <button onClick={() => vote(-1)} aria-label="Not helpful" className={cn("rounded p-1 hover:bg-muted", fb === -1 && "text-danger")}><ThumbsDown className="size-3.5" /></button>
        </> : null}
      </div>
    </div>
  );
}

function Section({ title, items, icon, tone }: { title: string; items: string[]; icon?: React.ReactNode; tone?: "amber" }) {
  return (
    <div className={cn("mt-2.5 rounded-lg p-2.5", tone === "amber" ? "bg-warning-50" : "bg-white")}>
      <p className={cn("flex items-center gap-1 text-[11.5px] font-semibold uppercase tracking-wide", tone === "amber" ? "text-warning" : "text-ink-3")}>{icon}{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px] text-ink-2">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = { confirmed_fact: "Confirmed fact", evidence_supported: "Evidence-supported", possible_explanation: "Possible explanation", unverified_hypothesis: "Unverified hypothesis", missing_information: "Missing information" };

/** Pending AI proposal — shows exactly what would be saved; the user picks items and applies or dismisses. */
function Recommendation({ rec, data, canApply }: { rec: Row; data: WorkspaceData; canApply: boolean }) {
  const p = rec.payload;
  const { exec, pending } = useAction();
  const items: { title: string; detail?: string; tag?: string }[] =
    p.kind === "solutions" ? p.solutions.map((s: Row) => ({ title: s.title, detail: s.explanation, tag: s.category })) :
    p.kind === "root_causes" ? p.root_causes.map((r: Row) => ({ title: r.title, detail: r.description, tag: STATUS_LABEL[r.status] })) :
    p.kind === "plan" ? p.tasks.map((t: Row) => ({ title: `${t.ref}. ${t.title}`, detail: `${t.duration_days} days${t.depends_on.length ? ` · after ${t.depends_on.join(", ")}` : ""} · ${t.suggested_role}`, tag: t.is_milestone ? "Milestone" : undefined })) :
    p.kind === "data_requests" ? p.requests.map((r: Row) => ({ title: r.title, detail: `${r.why} — ${r.method}` })) :
    p.kind === "problem_statement" ? p.kpis.map((k: Row) => ({ title: `KPI: ${k.name}`, detail: `${k.direction} · ${k.unit}` })) :
    p.kind === "scores" ? p.scores.map((s: Row) => ({ title: `${data.solutions.find((x) => x.id === s.option_id)?.title ?? "Solution"} — ${s.criterion_key}: ${s.score}/5`, detail: s.rationale })) : [];
  const [sel, setSel] = React.useState<number[]>(items.map((_, i) => i));
  const toggle = (i: number) => setSel(sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]);
  const title: Record<string, string> = { problem_statement: "Draft problem statement", data_requests: "Suggested data to collect", root_causes: "Draft root cause analysis", solutions: "Suggested solutions", scores: "Suggested scores", plan: "Draft implementation plan", assessment: "Results assessment", improvements: "Improvement recommendations" };
  return (
    <div className="rounded-2xl border border-secondary/30 bg-secondary-50/40 p-3.5">
      <div className="flex items-center justify-between"><p className="flex items-center gap-1.5 text-[13px] font-semibold text-secondary"><Sparkles className="size-3.5" />{title[p.kind] ?? p.kind}</p><Badge tone="purple">Needs your review</Badge></div>
      {p.kind === "problem_statement" ? <div className="mt-2 space-y-1.5 text-[12.5px] text-ink-2"><p><b>Statement:</b> {p.problem_statement}</p><p><b>Scope:</b> {p.scope}</p><p><b>Objectives:</b> {p.objectives}</p>
        {p.facts?.length ? <p><b>Facts:</b> {p.facts.join("; ")}</p> : null}{p.assumptions?.length ? <p className="text-warning"><b>Assumptions:</b> {p.assumptions.join("; ")}</p> : null}</div> : null}
      {p.kind === "root_causes" && p.five_whys ? <p className="mt-2 text-[12px] text-ink-3">Includes a Five Whys chain ({p.five_whys.whys.length} levels){p.fishbone ? ` and a fishbone with ${p.fishbone.categories.length} categories` : ""}. Diagrams are saved as editable drafts.</p> : null}
      {p.kind === "plan" && p.timeline_assumptions?.length ? <p className="mt-2 text-[12px] text-ink-3">Timeline assumptions: {p.timeline_assumptions.join("; ")}</p> : null}
      {p.kind === "scores" && p.trade_offs?.length ? <ul className="mt-2 list-disc pl-4 text-[12px] text-ink-2">{p.trade_offs.map((t: string) => <li key={t}>{t}</li>)}</ul> : null}
      {p.kind === "assessment" ? <div className="mt-2 text-[12.5px] text-ink-2"><Badge tone={p.verdict === "resolved" ? "green" : p.verdict === "insufficient_data" ? "amber" : "red"}>{p.verdict.replace(/_/g, " ")}</Badge><p className="mt-1.5">{p.reasoning}</p>
        {p.corrective_actions?.length ? <ul className="mt-1 list-disc pl-4">{p.corrective_actions.map((c: string) => <li key={c}>{c}</li>)}</ul> : null}</div> : null}
      {p.kind === "improvements" ? <div className="mt-2 text-[12.5px] text-ink-2"><Badge tone="blue">{p.sustainability.replace(/_/g, " ")}</Badge><ul className="mt-1 list-disc pl-4">{p.improvements.map((c: Row) => <li key={c.title}><b>{c.title}</b> — {c.rationale}</li>)}</ul>
        {p.recommend_new_cycle ? <p className="mt-1 font-medium">Recommends another improvement cycle.</p> : null}</div> : null}
      {items.length ? (
        <ul className="mt-2.5 max-h-72 space-y-1.5 overflow-y-auto">{items.map((it, i) => (
          <li key={i}><label className="flex cursor-pointer gap-2 rounded-lg bg-white p-2 text-[12.5px] ring-1 ring-line">
            <input type="checkbox" checked={sel.includes(i)} onChange={() => toggle(i)} disabled={!canApply} className="mt-0.5" />
            <span className="min-w-0"><span className="font-medium text-ink">{it.title}</span>{it.tag ? <Badge className="ml-1.5" tone="gray">{it.tag}</Badge> : null}{it.detail ? <span className="block text-ink-3">{it.detail}</span> : null}</span>
          </label></li>))}</ul>
      ) : null}
      {canApply ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" loading={pending} disabled={items.length > 0 && sel.length === 0} onClick={() => exec(() => applyRecommendation(rec.id, items.length && sel.length < items.length ? sel : undefined), { success: "Saved to the project" })}><Check />{items.length ? `Save ${sel.length} selected` : "Save to project"}</Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => exec(() => dismissRecommendation(rec.id), { success: "Dismissed" })}><X />Dismiss</Button>
        </div>
      ) : null}
    </div>
  );
}
