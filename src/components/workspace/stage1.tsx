"use client";
import * as React from "react";
import { Sparkles } from "lucide-react";
import { Card, CardBody, CardHeader, Field, Input, Select, Textarea, Badge } from "@/components/ui/primitives";
import { useAutosave, SaveIndicator } from "@/components/ui/client";
import { saveProblemDefinition } from "@/server/actions/projects";
import { KpiList } from "./kpis";
import type { StageProps } from "./types";

const FIELDS: [string, string, string, boolean?][] = [
  ["description", "What is happening?", "Describe the problem factually. Include numbers where you have them.", true],
  ["location", "Where is it happening?", "Site, department, process, product, region…"],
  ["started_on", "When did it start?", "A date or period"],
  ["frequency", "How frequently does it occur?", "e.g. 3–4 times per week"],
  ["people_affected", "Who is affected?", "Customers, teams, roles"],
  ["business_impact", "Business impact", "Cost, revenue, customers, safety, reputation", true],
  ["current_performance", "Current performance", "Today's measurable level, e.g. 82% on-time"],
  ["desired_performance", "Desired performance", "Target level, e.g. ≥ 95% on-time"],
  ["objectives", "Project objectives", "What this project must achieve", true],
  ["scope", "Investigation scope", "What is in and out of scope", true],
  ["assumptions", "Initial assumptions", "Beliefs not yet verified — they will be tested", true],
  ["previous_attempts", "Existing attempts to solve it", "What has been tried and what happened", true],
  ["constraints", "Constraints and limitations", "Budget, time, policy, people", true],
  ["available_budget", "Available budget", "e.g. Up to USD 20,000"],
];

export function Stage1({ data, access }: StageProps) {
  const ro = access === "view";
  const init = data.problem;
  const [v, setV] = React.useState<Record<string, string>>(() => Object.fromEntries([...FIELDS.map(([k]) => [k, init[k] ?? ""]), ["title", init.title ?? ""], ["problem_statement", init.problem_statement ?? ""], ["severity", init.severity ?? "medium"]]));
  const state = useAutosave(v, (val) => saveProblemDefinition(data.project.id, val as never));
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const pa = data.stages.find((s) => s.stage === 1)?.data?.preliminary_assessment;
  const tq: string[] = data.template?.content?.questions ?? [];

  return (
    <div className="space-y-6">
      {pa || tq.length ? (
        <Card className="border-secondary/20 bg-secondary-50/30">
          <CardHeader title={<span className="flex items-center gap-2"><Sparkles className="size-4 text-secondary" />Guidance</span>} description={pa ? "From the AI preliminary assessment and your template" : "From your template"} />
          <CardBody className="grid gap-4 text-[13px] text-ink-2 md:grid-cols-2">
            {pa ? <div><p className="font-medium text-ink">AI summary <Badge tone="gray">confidence {pa.confidence}</Badge></p><p className="mt-1">{pa.summary}</p>
              {pa.clarifying_questions?.length ? <><p className="mt-3 font-medium text-ink">Questions to answer</p><ul className="mt-1 list-disc pl-4">{pa.clarifying_questions.map((q: string) => <li key={q}>{q}</li>)}</ul></> : null}</div> : null}
            {tq.length ? <div><p className="font-medium text-ink">Template questions</p><ul className="mt-1 list-disc pl-4">{tq.map((q) => <li key={q}>{q}</li>)}</ul></div> : null}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Problem definition" description="Saved automatically as you type. Every change is kept in version history." action={<SaveIndicator state={state} />} />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <Field label="Problem title" htmlFor="pd-title"><Input id="pd-title" value={v.title} onChange={set("title")} disabled={ro} /></Field>
            <Field label="Severity" htmlFor="pd-sev"><Select id="pd-sev" value={v.severity} onChange={set("severity")} disabled={ro}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></Select></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(([k, label, hint, wide]) => (
              <Field key={k} label={label} htmlFor={`pd-${k}`} className={wide ? "sm:col-span-2" : ""}>
                {wide ? <Textarea id={`pd-${k}`} value={v[k]} onChange={set(k)} placeholder={hint} rows={2} disabled={ro} /> : <Input id={`pd-${k}`} value={v[k]} onChange={set(k)} placeholder={hint} disabled={ro} />}
              </Field>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card className="border-primary/30">
        <CardHeader title="Problem statement" description="One or two sentences: what, where, since when, how much, and the gap to the target. Ask the AI to draft it, then edit." />
        <CardBody>
          <Textarea value={v.problem_statement} onChange={set("problem_statement")} rows={3} disabled={ro} aria-label="Problem statement"
            placeholder="e.g. Since March 2026, 18% of Dubai deliveries arrive more than 24h late (target ≤ 5%), causing ~120 complaints per month." />
        </CardBody>
      </Card>

      <KpiList data={data} access={access} title="Key performance indicators" description="How you will measure the problem and its improvement." />
    </div>
  );
}
