"use client";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { TaskBoard } from "./tasks";
import { RiskRegister } from "./risks";
import { KpiList } from "./kpis";
import type { StageProps } from "./types";

export function Stage6({ data, access }: StageProps) {
  const selected = data.solutions.find((s) => s.status === "selected");
  const assumptions: string[] = data.stages.find((s) => s.stage === 6)?.data?.timeline_assumptions ?? [];
  return (
    <div className="space-y-5">
      {selected ? <Card className="bg-subtle"><CardBody className="text-[13px]"><span className="text-ink-3">Planning the approved solution:</span> <b>{selected.title}</b>{selected.expected_time ? <span className="text-ink-3"> · expected {selected.expected_time}</span> : null}</CardBody></Card>
        : <p className="rounded-xl bg-warning-50 p-3 text-[13px] text-warning">No solution has been approved yet (Stage V). You can still draft the plan.</p>}
      <TaskBoard data={data} access={access} />
      {assumptions.length ? <Card><CardHeader title="Timeline assumptions" description="Stated by the AI when drafting the plan — check them." /><CardBody><ul className="list-disc pl-5 text-[13px] text-ink-2">{assumptions.map((a) => <li key={a}>{a}</li>)}</ul></CardBody></Card> : null}
      <RiskRegister data={data} access={access} />
      <KpiList data={data} access={access} title="KPIs and targets" description="Every KPI needs a baseline and target so Stage VII can test success." />
    </div>
  );
}
