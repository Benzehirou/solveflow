"use client";
import * as React from "react";
import { Plus, Trash2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardBody, CardHeader, Input, Select } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { saveCriteria, saveScore } from "@/server/actions/decisions";
import { computeMatrix, sensitivity, validateCriteria, weightsTotal, slugKey, type Criterion } from "@/lib/decision/matrix";
import { RankingChart, CostBenefitScatter } from "@/components/charts";
import { cn } from "@/lib/utils";

export type MatrixOption = { id: string; title: string };

export function DecisionMatrix({ decisionId, criteria, options, scores, canEdit }: { decisionId: string; criteria: Criterion[]; options: MatrixOption[]; scores: { option_id: string; criterion_key: string; score: number; rationale?: string }[]; canEdit: boolean }) {
  const { exec, pending } = useAction();
  const [crit, setCrit] = React.useState<Criterion[]>(criteria);
  const [local, setLocal] = React.useState(scores);
  const serverKey = JSON.stringify([criteria, scores]);
  const [seenKey, setSeenKey] = React.useState(serverKey);
  if (serverKey !== seenKey) { setSeenKey(serverKey); setCrit(criteria); setLocal(scores); }
  const critDirty = JSON.stringify(crit) !== JSON.stringify(criteria);
  const err = validateCriteria(crit);
  const ranked = computeMatrix(criteria, options, local);
  const sens = sensitivity(criteria, options, local);
  const score = (o: string, c: string) => local.find((s) => s.option_id === o && s.criterion_key === c);
  const setScore = (o: string, c: string, v: number) => {
    setLocal((l) => [...l.filter((s) => !(s.option_id === o && s.criterion_key === c)), { option_id: o, criterion_key: c, score: v }]);
    exec(() => saveScore(decisionId, o, c, v), { refresh: false });
  };
  const effKey = criteria.find((c) => c.key === "effectiveness")?.key ?? criteria[0]?.key;
  const costKey = criteria.find((c) => c.key === "cost")?.key;
  const riskKey = criteria.find((c) => c.key === "risk")?.key;
  const feasKey = criteria.find((c) => c.key === "feasibility")?.key;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Evaluation criteria" description="Weights must total 100%. For every criterion, score 5 = most favourable (e.g. cheapest, lowest risk, fastest)." />
        <CardBody className="space-y-2">
          {crit.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px_120px_24px] items-center gap-2">
              <Input className="h-8 text-[13px]" value={c.label} disabled={!canEdit} onChange={(e) => setCrit(crit.map((x, j) => j === i ? { ...x, label: e.target.value, key: x.key.startsWith("c_") || !criteria.some((o) => o.key === x.key) ? slugKey(e.target.value) : x.key } : x))} aria-label="Criterion" />
              <div className="relative"><Input className="h-8 pr-6 text-[13px]" type="number" min={0} max={100} value={c.weight} disabled={!canEdit} onChange={(e) => setCrit(crit.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x))} aria-label="Weight" /><span className="absolute right-2 top-1.5 text-xs text-ink-3">%</span></div>
              <Select className="h-8 text-[13px]" value={c.direction ?? "benefit"} disabled={!canEdit} onChange={(e) => setCrit(crit.map((x, j) => j === i ? { ...x, direction: e.target.value as "benefit" } : x))} aria-label="Type"><option value="benefit">Benefit</option><option value="cost">Cost / risk</option></Select>
              {canEdit ? <button onClick={() => setCrit(crit.filter((_, j) => j !== i))} aria-label="Remove criterion"><Trash2 className="size-3.5 text-ink-3" /></button> : <span />}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className={cn("text-[12.5px]", weightsTotal(crit) === 100 ? "text-success" : "text-warning")}>Total: {weightsTotal(crit)}%</span>
            {canEdit ? <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setCrit([...crit, { key: `c_${Date.now().toString(36)}`, label: "New criterion", weight: 0, direction: "benefit" }])}><Plus />Add</Button>
              {critDirty ? <Button size="sm" disabled={Boolean(err)} title={err ?? undefined} loading={pending} onClick={() => exec(() => saveCriteria(decisionId, crit), { success: "Criteria saved" })}>Save criteria</Button> : null}
            </div> : null}
          </div>
          {critDirty && err ? <p className="text-[12px] text-warning">{err}</p> : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Weighted decision matrix" description="Scores save automatically. Totals are weighted averages on the 1–5 scale." />
        <CardBody className="overflow-x-auto">
          {options.length ? (
            <table className="w-full min-w-[560px] text-[13px]">
              <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Option</th>{criteria.map((c) => <th key={c.key} className="pb-2 text-center font-medium">{c.label}<span className="block font-normal">{c.weight}%</span></th>)}<th className="pb-2 text-right font-medium">Weighted</th></tr></thead>
              <tbody className="divide-y divide-line">{options.map((o) => {
                const r = ranked.find((x) => x.id === o.id)!;
                return (
                  <tr key={o.id}>
                    <td className="py-2 pr-2 font-medium">{o.title}</td>
                    {criteria.map((c) => { const s = score(o.id, c.key); return (
                      <td key={c.key} className="px-1 py-2 text-center">
                        <Select className={cn("mx-auto h-8 w-16 text-center text-[13px]", !s && "border-warning/50")} value={s?.score ?? ""} disabled={!canEdit} onChange={(e) => setScore(o.id, c.key, Number(e.target.value))} aria-label={`${o.title} — ${c.label}`} title={s?.rationale}>
                          <option value="" disabled>–</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                        </Select>
                      </td>); })}
                    <td className="py-2 text-right tabular-nums">{r.complete ? <b>{r.total.toFixed(2)}</b> : <span className="text-warning">incomplete</span>}</td>
                  </tr>);
              })}</tbody>
            </table>
          ) : <p className="text-sm text-ink-3">Add options to compare.</p>}
        </CardBody>
      </Card>

      {ranked.some((r) => r.complete) ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card><CardHeader title="Ranking" /><CardBody><RankingChart items={ranked.filter((r) => r.complete)} /></CardBody></Card>
          {effKey && costKey ? <Card><CardHeader title="Cost–benefit" description="Upper right = effective and affordable" /><CardBody>
            <CostBenefitScatter items={options.map((o) => ({ title: o.title, cost: score(o.id, costKey)?.score ?? 0, benefit: score(o.id, effKey)?.score ?? 0 })).filter((x) => x.cost && x.benefit)} />
          </CardBody></Card> : null}
          {riskKey || feasKey ? <Card className="xl:col-span-2"><CardHeader title="Risk & feasibility comparison" /><CardBody className="overflow-x-auto">
            <table className="w-full text-[13px]"><thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-medium">Option</th>{riskKey ? <th className="pb-2 font-medium">Risk (5 = lowest)</th> : null}{feasKey ? <th className="pb-2 font-medium">Feasibility</th> : null}<th className="pb-2 font-medium">Overall</th></tr></thead>
              <tbody className="divide-y divide-line">{ranked.map((r) => <tr key={r.id}><td className="py-2 font-medium">{r.title}</td>{riskKey ? <td><Bar v={r.breakdown[riskKey]} /></td> : null}{feasKey ? <td><Bar v={r.breakdown[feasKey]} /></td> : null}<td className="tabular-nums">{r.complete ? `${r.percent}%` : "—"}</td></tr>)}</tbody></table>
          </CardBody></Card> : null}
        </div>
      ) : null}

      {sens.length ? (
        <Card>
          <CardHeader title="Sensitivity analysis" description="Does the leading option change if a criterion's weight moves ±10 points?" />
          <CardBody>
            <ul className="grid gap-2 sm:grid-cols-2">{sens.map((s) => (
              <li key={s.criterion} className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2 text-[13px]"><span>{s.label}</span>
                {s.stable ? <Badge tone="green">Stable</Badge> : <Badge tone="amber">Leader changes to {options.find((o) => o.id === (s.leaderAtMinus !== ranked[0].id ? s.leaderAtMinus : s.leaderAtPlus))?.title}</Badge>}</li>
            ))}</ul>
            <p className="mt-3 flex gap-1.5 text-[12px] text-ink-3"><Info className="size-3.5 shrink-0" />{sens.every((s) => s.stable) ? "The ranking is robust to reasonable changes in weights." : "The ranking depends on how much weight you give some criteria — discuss these trade-offs before approving."}</p>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function Bar({ v }: { v: number | null }) {
  if (v === null || v === undefined) return <span className="text-ink-3">—</span>;
  return <span className="flex items-center gap-2"><span className="h-1.5 w-24 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(v / 5) * 100}%` }} /></span>{v}</span>;
}
