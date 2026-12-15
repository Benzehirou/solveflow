/* eslint-disable @typescript-eslint/no-explicit-any */
// Completion conditions per stage. Used for progress display, "what's missing" guidance and to gate approval requests.

export type CompletionInput = {
  problem: any; evidence: any[]; analyses: any[]; rootCauses: any[]; solutions: any[]; decision: any | null;
  tasks: any[]; kpis: any[]; measurements: any[]; tests: any[]; reviews: any[];
};
export type Check = { label: string; met: boolean; hint: string };

const filled = (v: unknown) => typeof v === "string" ? v.trim().length > 0 : v !== null && v !== undefined;

export function stageChecks(stage: number, d: CompletionInput): Check[] {
  const p = d.problem ?? {};
  switch (stage) {
    case 1: return [
      { label: "Problem title and description", met: filled(p.title) && filled(p.description), hint: "Describe what is happening." },
      { label: "Current and desired performance", met: filled(p.current_performance) && filled(p.desired_performance), hint: "State today's performance and the target." },
      { label: "Measurable problem statement", met: filled(p.problem_statement), hint: "Ask the AI to help draft one, then edit it." },
      { label: "Scope defined", met: filled(p.scope), hint: "Say what is in and out of scope." },
    ];
    case 2: return [
      { label: "At least one evidence item", met: d.evidence.length > 0, hint: "Upload a document or record an observation." },
      { label: "Reliability rated for each item", met: d.evidence.length > 0 && d.evidence.every((e) => e.reliability !== "unverified"), hint: "Rate how reliable each source is." },
    ];
    case 3: return [
      { label: "At least one analysis", met: d.analyses.length > 0, hint: "Build a Five Whys, fishbone or Pareto analysis." },
      { label: "Root cause with validation status", met: d.rootCauses.length > 0, hint: "Record at least one root cause and how it is supported." },
    ];
    case 4: return [{ label: "At least two candidate solutions", met: d.solutions.filter((s) => s.status !== "rejected").length >= 2, hint: "Generate alternatives — never just one answer." }];
    case 5: return [
      { label: "All solutions scored", met: Boolean(d.decision) && d.solutions.filter((s) => s.status !== "rejected").length > 0, hint: "Score each solution on each criterion." },
      { label: "Decision approved by an authorized person", met: d.decision?.status === "approved", hint: "A project manager must approve the selection." },
    ];
    case 6: return [
      { label: "Tasks with owners and dates", met: d.tasks.length > 0 && d.tasks.every((t) => t.assignee_id && t.due_date), hint: "Assign every task and set deadlines." },
      { label: "KPI with baseline and target", met: d.kpis.some((k) => k.baseline !== null && k.target !== null), hint: "Define how success will be measured." },
    ];
    case 7: return [
      { label: "Test results recorded", met: d.tests.some((t) => t.outcome !== "pending"), hint: "Record what was tested and the outcome." },
      { label: "After-implementation KPI measurements", met: d.measurements.some((m) => m.phase === "after"), hint: "Measure the KPIs after implementation." },
    ];
    case 8: return [{ label: "At least one improvement review", met: d.reviews.length > 0, hint: "Review sustainability and lessons learned." }];
    default: return [];
  }
}

export const isStageReady = (stage: number, d: CompletionInput) => stageChecks(stage, d).every((c) => c.met);
