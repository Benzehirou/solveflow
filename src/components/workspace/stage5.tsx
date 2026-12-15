"use client";
import * as React from "react";
import { Scale, ShieldCheck, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, Select, Textarea } from "@/components/ui/primitives";
import { Markdown, useAction } from "@/components/ui/client";
import { ensureProjectDecision, approveDecision, reopenDecision } from "@/server/actions/decisions";
import { DecisionMatrix } from "@/components/decision-matrix";
import { computeMatrix, type Score } from "@/lib/decision/matrix";
import { fmtDate } from "@/lib/utils";
import type { StageProps } from "./types";

export function Stage5({ data, access }: StageProps) {
  const { exec, pending } = useAction();
  const d = data.decision;
  const options = data.solutions.filter((s) => s.status !== "rejected").map((s) => ({ id: s.id, title: s.title }));
  const ranked = d ? computeMatrix(d.criteria, options, data.scores as Score[]) : [];
  const [choice, setChoice] = React.useState<string>(d?.selected_option_id ?? ranked[0]?.id ?? "");
  const [why, setWhy] = React.useState<string>(d?.justification ?? "");
  const approved = d?.status === "approved";
  const canEdit = access !== "view" && !approved;
  const person = (id: string) => data.people.find((p) => p.id === id)?.name ?? "an authorized approver";

  if (options.length < 1) return <EmptyState icon={<Scale />} title="No solutions to compare" description="Generate at least two solutions in Stage IV first." />;
  if (!d) return (
    <EmptyState icon={<Scale />} title="Set up the decision" description="Create a weighted decision matrix using the default criteria (effectiveness 30%, cost 20%, feasibility 20%, time 15%, risk 15%) — you can change them."
      action={access !== "view" ? <Button loading={pending} onClick={() => exec(() => ensureProjectDecision(data.project.id))}>Create decision matrix</Button> : undefined} />
  );

  return (
    <div className="space-y-5">
      {approved ? (
        <Card className="border-success/40 bg-success-50/40 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="flex items-center gap-2 font-semibold text-success"><ShieldCheck className="size-5" />Decision approved</p>
              <p className="mt-1 text-sm">Selected: <b>{data.solutions.find((s) => s.id === d.selected_option_id)?.title}</b> — approved by {person(d.approved_by)} on {fmtDate(d.approved_at)}.</p>
              {d.justification ? <p className="mt-2 whitespace-pre-wrap text-[13px] text-ink-2">{d.justification}</p> : null}</div>
            {access === "manage" ? <Button size="sm" variant="secondary" onClick={() => confirm("Reopen the decision? Stage V will need approval again.") && exec(() => reopenDecision(d.id), { success: "Decision reopened" })}><RotateCcw />Reopen</Button> : null}
          </div>
        </Card>
      ) : null}

      <DecisionMatrix decisionId={d.id} criteria={d.criteria} options={options} scores={data.scores as Score[]} canEdit={canEdit} />

      {d.ai_recommendation ? (
        <Card className="border-secondary/30"><CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" />AI analysis of trade-offs</span>} description="Advisory only — the decision belongs to an authorized person." />
          <CardBody><Markdown text={d.ai_recommendation} /></CardBody></Card>
      ) : null}

      <Card>
        <CardHeader title="Advantages and disadvantages" />
        <CardBody className="grid gap-3 md:grid-cols-2">
          {data.solutions.filter((s) => s.status !== "rejected").map((s) => (
            <div key={s.id} className="rounded-xl border border-line p-3 text-[13px]">
              <p className="font-medium">{s.title}</p>
              <p className="mt-1 text-success">+ {s.expected_benefits || "Benefits not documented"}</p>
              <p className="mt-1 text-danger">− {[s.risks, s.limitations].filter(Boolean).join(" · ") || "Risks/limitations not documented"}</p>
            </div>
          ))}
        </CardBody>
      </Card>

      {!approved && access !== "view" ? (
        <Card className="border-primary/30">
          <CardHeader title="Final decision" description={access === "manage" ? "Choose the solution and document why. Approval locks the matrix and completes Stage V." : "A project manager must approve the final selection."} />
          <CardBody className="space-y-4">
            <Field label="Selected solution"><Select value={choice} onChange={(e) => setChoice(e.target.value)}>{ranked.map((r, i) => <option key={r.id} value={r.id}>{r.title} — {r.complete ? `${r.total.toFixed(2)}/5` : "incomplete"}{i === 0 && r.complete ? " (highest score)" : ""}</option>)}</Select></Field>
            {ranked[0] && choice && choice !== ranked[0].id ? <Badge tone="amber">You are choosing an option that does not have the highest score — explain why below.</Badge> : null}
            <Field label="Decision justification" hint="Why this option; trade-offs accepted; key assumptions."><Textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={4} /></Field>
            {access === "manage" ? <div className="flex justify-end"><Button loading={pending} disabled={!choice || why.trim().length < 10} onClick={() => exec(() => approveDecision(d.id, choice, why), { success: "Decision approved" })}><ShieldCheck />Approve decision</Button></div> : null}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
