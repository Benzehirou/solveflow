"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as React from "react";
import { Plus, Trash2, Sparkles, CheckCircle2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Field, Input, Select, Textarea, EmptyState } from "@/components/ui/primitives";
import { useAction, useAutosave, SaveIndicator, Markdown, Tabs } from "@/components/ui/client";
import { DecisionMatrix } from "@/components/decision-matrix";
import { updateDecision, approveDecision, reopenDecision, adviseDecision } from "@/server/actions/decisions";
import { computeMatrix, type Score } from "@/lib/decision/matrix";

type Option = { id: string; title: string; description: string; cost: string; benefits: string; risks: string; pros: string; cons: string; expected_outcome: string };
type Opinion = { name: string; role: string; stance: "support" | "neutral" | "oppose"; opinion: string };
type Scenario = { name: string; description: string; best_option_id: string | null };

export function DecisionEditor({ decision, scores, canEdit: owner }: { decision: any; scores: Score[]; canEdit: boolean }) {
  const approved = decision.status === "approved";
  const canEdit = owner && !approved;
  const [tab, setTab] = React.useState("options");
  const [form, setForm] = React.useState({
    title: decision.title as string, context: decision.context as string, assumptions: decision.assumptions as string,
    options: (decision.options ?? []) as Option[], stakeholder_opinions: (decision.stakeholder_opinions ?? []) as Opinion[], scenarios: (decision.scenarios ?? []) as Scenario[],
  });
  const valid = { ...form, options: form.options.filter((o) => o.title.trim()), title: form.title.trim() || decision.title };
  const state = useAutosave(valid, (v) => canEdit ? updateDecision(decision.id, v) : Promise.resolve({ ok: true }));
  const { exec, pending } = useAction();
  const ranked = computeMatrix(decision.criteria, valid.options, scores);
  const [pick, setPick] = React.useState<string>(decision.selected_option_id ?? ranked[0]?.id ?? "");
  const [why, setWhy] = React.useState<string>(decision.justification ?? "");
  const setOpt = (i: number, patch: Partial<Option>) => setForm({ ...form, options: form.options.map((o, j) => j === i ? { ...o, ...patch } : o) });
  const newOpt = (): Option => ({ id: crypto.randomUUID().slice(0, 12), title: "", description: "", cost: "", benefits: "", risks: "", pros: "", cons: "", expected_outcome: "" });

  return (
    <div className="space-y-5">
      {approved ? <Card className="border-success/40 bg-success-50"><CardBody className="flex flex-wrap items-center gap-3 text-[13px]"><CheckCircle2 className="size-5 text-success" />
        <span className="flex-1">Approved: <b>{form.options.find((o) => o.id === decision.selected_option_id)?.title ?? "—"}</b>. {decision.justification}</span>
        {owner ? <Button size="sm" variant="ghost" loading={pending} onClick={() => exec(() => reopenDecision(decision.id), { success: "Decision reopened" })}><RotateCcw />Reopen</Button> : null}</CardBody></Card> : null}
      <Card>
        <CardHeader title="Context" action={canEdit ? <SaveIndicator state={state} /> : null} />
        <CardBody className="grid gap-4 md:grid-cols-2">
          <Field label="Decision" htmlFor="t"><Input id="t" disabled={!canEdit} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <div />
          <Field label="Background and context" htmlFor="c"><Textarea id="c" rows={4} disabled={!canEdit} value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} /></Field>
          <Field label="Assumptions" htmlFor="a"><Textarea id="a" rows={4} disabled={!canEdit} value={form.assumptions} onChange={(e) => setForm({ ...form, assumptions: e.target.value })} /></Field>
        </CardBody>
      </Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ id: "options", label: "Options", count: form.options.length }, { id: "matrix", label: "Weighted matrix" }, { id: "stakeholders", label: "Stakeholders", count: form.stakeholder_opinions.length }, { id: "scenarios", label: "Scenarios", count: form.scenarios.length }]} />
      {tab === "options" ? (
        <div className="space-y-3">
          {form.options.map((o, i) => (
            <Card key={o.id}><CardBody className="grid gap-3 md:grid-cols-2">
              <div className="flex items-end gap-2 md:col-span-2"><Field label={`Option ${i + 1}`} className="flex-1"><Input disabled={!canEdit} value={o.title} onChange={(e) => setOpt(i, { title: e.target.value })} placeholder="Option name" /></Field>
                {canEdit ? <Button variant="ghost" size="icon" aria-label="Remove option" onClick={() => setForm({ ...form, options: form.options.filter((_, j) => j !== i) })}><Trash2 /></Button> : null}</div>
              {(["description", "expected_outcome", "cost", "benefits", "risks", "pros", "cons"] as const).map((k) => (
                <Field key={k} label={k.replace("_", " ").replace(/^./, (c) => c.toUpperCase())}>{k === "cost" ? <Input disabled={!canEdit} value={o[k]} onChange={(e) => setOpt(i, { [k]: e.target.value })} /> : <Textarea rows={2} disabled={!canEdit} value={o[k]} onChange={(e) => setOpt(i, { [k]: e.target.value })} />}</Field>))}
            </CardBody></Card>))}
          {!form.options.length ? <EmptyState title="No options yet" description="Add at least two options to compare." /> : null}
          {canEdit && form.options.length < 15 ? <Button variant="secondary" onClick={() => setForm({ ...form, options: [...form.options, newOpt()] })}><Plus />Add option</Button> : null}
        </div>
      ) : null}
      {tab === "matrix" ? (valid.options.length >= 2 ? <DecisionMatrix decisionId={decision.id} criteria={decision.criteria} options={valid.options} scores={scores} canEdit={canEdit} /> : <EmptyState title="Add at least two named options" description="The matrix compares options against weighted criteria." />) : null}
      {tab === "stakeholders" ? (
        <Card><CardBody className="space-y-3">
          {form.stakeholder_opinions.map((s, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-line p-3 md:grid-cols-[1fr_1fr_140px_auto]">
              <Input disabled={!canEdit} placeholder="Name" value={s.name} onChange={(e) => setForm({ ...form, stakeholder_opinions: form.stakeholder_opinions.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
              <Input disabled={!canEdit} placeholder="Role" value={s.role} onChange={(e) => setForm({ ...form, stakeholder_opinions: form.stakeholder_opinions.map((x, j) => j === i ? { ...x, role: e.target.value } : x) })} />
              <Select disabled={!canEdit} value={s.stance} onChange={(e) => setForm({ ...form, stakeholder_opinions: form.stakeholder_opinions.map((x, j) => j === i ? { ...x, stance: e.target.value as Opinion["stance"] } : x) })} aria-label="Stance"><option value="support">Supports</option><option value="neutral">Neutral</option><option value="oppose">Opposes</option></Select>
              {canEdit ? <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setForm({ ...form, stakeholder_opinions: form.stakeholder_opinions.filter((_, j) => j !== i) })}><Trash2 /></Button> : <span />}
              <Textarea className="md:col-span-4" rows={2} disabled={!canEdit} placeholder="Opinion" value={s.opinion} onChange={(e) => setForm({ ...form, stakeholder_opinions: form.stakeholder_opinions.map((x, j) => j === i ? { ...x, opinion: e.target.value } : x) })} />
            </div>))}
          {canEdit ? <Button variant="secondary" onClick={() => setForm({ ...form, stakeholder_opinions: [...form.stakeholder_opinions, { name: "", role: "", stance: "neutral", opinion: "" }] })}><Plus />Add stakeholder</Button> : null}
          {!form.stakeholder_opinions.length && !canEdit ? <p className="text-sm text-ink-3">No stakeholder opinions recorded.</p> : null}
        </CardBody></Card>
      ) : null}
      {tab === "scenarios" ? (
        <Card><CardBody className="space-y-3">
          <p className="text-[13px] text-ink-2">Describe how the situation could unfold and which option would be best in each case.</p>
          {form.scenarios.map((sc, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-line p-3 md:grid-cols-[1fr_220px_auto]">
              <Input disabled={!canEdit} placeholder="Scenario (e.g. demand drops 20%)" value={sc.name} onChange={(e) => setForm({ ...form, scenarios: form.scenarios.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
              <Select disabled={!canEdit} value={sc.best_option_id ?? ""} onChange={(e) => setForm({ ...form, scenarios: form.scenarios.map((x, j) => j === i ? { ...x, best_option_id: e.target.value || null } : x) })} aria-label="Best option"><option value="">Best option…</option>{valid.options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</Select>
              {canEdit ? <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setForm({ ...form, scenarios: form.scenarios.filter((_, j) => j !== i) })}><Trash2 /></Button> : <span />}
              <Textarea className="md:col-span-3" rows={2} disabled={!canEdit} placeholder="Description" value={sc.description} onChange={(e) => setForm({ ...form, scenarios: form.scenarios.map((x, j) => j === i ? { ...x, description: e.target.value } : x) })} />
            </div>))}
          {canEdit ? <Button variant="secondary" onClick={() => setForm({ ...form, scenarios: [...form.scenarios, { name: "", description: "", best_option_id: null }] })}><Plus />Add scenario</Button> : null}
        </CardBody></Card>
      ) : null}
      <Card>
        <CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" />AI trade-off analysis</span>} description="Advisory only — based on the options, scores and opinions recorded above."
          action={canEdit ? <Button size="sm" variant="soft" loading={pending} disabled={valid.options.length < 2} onClick={() => exec(() => adviseDecision(decision.id), { success: "Analysis updated" })}>{decision.ai_recommendation ? "Refresh" : "Analyse"}</Button> : null} />
        <CardBody>{decision.ai_recommendation ? <Markdown text={decision.ai_recommendation} /> : <p className="text-[13px] text-ink-3">No analysis yet.</p>}</CardBody>
      </Card>
      {canEdit && valid.options.length >= 2 ? (
        <Card><CardHeader title="Final decision" description="Your decision, with a documented justification. The AI never approves decisions." />
          <CardBody className="space-y-3">
            <Field label="Selected option" htmlFor="pick"><Select id="pick" value={pick} onChange={(e) => setPick(e.target.value)}>{ranked.map((r, i) => <option key={r.id} value={r.id}>{r.title} — score {r.total}{i === 0 ? " (highest)" : ""}</option>)}</Select></Field>
            {ranked[0] && pick && pick !== ranked[0].id ? <Badge tone="amber">You are not choosing the highest-scored option — explain why below.</Badge> : null}
            <Field label="Justification" htmlFor="why"><Textarea id="why" rows={3} value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
            <Button loading={pending} disabled={!pick || why.trim().length < 10} onClick={() => exec(() => approveDecision(decision.id, pick, why), { success: "Decision approved" })}><CheckCircle2 />Approve decision</Button>
          </CardBody></Card>
      ) : null}
    </div>
  );
}
