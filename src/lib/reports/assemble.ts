// Builds report content strictly from saved project data. Anything absent is shown as an explicit
// "missing" block — the report never fills gaps with invented results.
import { STAGES } from "@/lib/stages";
import { computeMatrix, type Criterion } from "@/lib/decision/matrix";
import { REPORT_FORMATS, type ReportBlock, type ReportContent, type ReportFormat, type ReportSection, type ReportMeta } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ReportData = {
  project: any; problem: any; stages: any[]; evidence: any[]; findings: any[]; analyses: any[]; rootCauses: any[];
  solutions: any[]; decision: any | null; scores: any[]; tasks: any[]; risks: any[]; kpis: any[]; measurements: any[];
  tests: any[]; reviews: any[]; members: { name: string; id: string }[]; stageApprovals: any[];
};

const missing = (what: string): ReportBlock => ({ type: "missing", text: `${what} — not yet recorded in this project.` });
const p = (text: string | null | undefined): ReportBlock[] => (text && text.trim() ? [{ type: "p", text: text.trim() }] : []);
const fmtDate = (d?: string | null) => (d ? new Date(d + (d.length === 10 ? "T00:00:00Z" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—");
const STATUS_LABEL: Record<string, string> = {
  confirmed_fact: "Confirmed fact", evidence_supported: "Evidence-supported", possible_explanation: "Possible explanation",
  unverified_hypothesis: "Unverified hypothesis", missing_information: "Missing information",
};

export function kpiComparison(kpis: any[], measurements: any[]) {
  return kpis.map((k) => {
    const ms = measurements.filter((m) => m.kpi_id === k.id).sort((a, b) => a.measured_on.localeCompare(b.measured_on));
    const before = ms.filter((m) => m.phase === "before").at(-1)?.value ?? k.baseline ?? null;
    const after = ms.filter((m) => m.phase === "after").at(-1)?.value ?? null;
    const change = before !== null && after !== null ? Number(after) - Number(before) : null;
    const improved = change === null ? null : k.direction === "increase" ? change > 0 : change < 0;
    const targetMet = after === null || k.target === null || k.target === undefined ? null : k.direction === "increase" ? Number(after) >= Number(k.target) : Number(after) <= Number(k.target);
    return { name: k.name as string, unit: (k.unit as string) || "", direction: k.direction as string, before, after, target: k.target ?? null, change, improved, targetMet };
  });
}

export function assembleReport(data: ReportData, format: ReportFormat, meta: Omit<ReportMeta, "format">): ReportContent {
  const { project, problem: pd } = data;
  const nameOf = (id?: string | null) => data.members.find((m) => m.id === id)?.name ?? (id ? "Team member" : "Unassigned");
  const evLabel = (ids: string[]) => (ids ?? []).map((id) => {
    const i = data.evidence.findIndex((e) => e.id === id);
    return i >= 0 ? `E-${i + 1}` : null;
  }).filter(Boolean).join(", ");
  const selected = data.solutions.find((s) => s.status === "selected") ?? (data.decision?.selected_option_id ? data.solutions.find((s) => s.id === data.decision.selected_option_id) : null);
  const kc = kpiComparison(data.kpis, data.measurements);
  const passed = data.tests.filter((t) => t.outcome === "passed").length;
  const failed = data.tests.filter((t) => t.outcome === "failed").length;
  const approvedStages = data.stages.filter((s) => s.status === "approved").length;
  const ai7 = data.stages.find((s) => s.stage === 7)?.data?.ai_assessment;
  const stage7 = data.stages.find((s) => s.stage === 7)?.data ?? {};
  const totalBudget = data.tasks.reduce((a, t) => a + (Number(t.budget) || 0), 0);
  const totalActual = data.tasks.reduce((a, t) => a + (Number(t.actual_cost) || 0), 0);
  const cur = project.currency || "USD";
  const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 });

  const outcomeSentence = (() => {
    if (!kc.some((k) => k.after !== null) && !data.tests.length) return "Implementation results have not yet been recorded, so it is not yet possible to say whether the problem has been solved.";
    const improved = kc.filter((k) => k.improved).length;
    const measured = kc.filter((k) => k.after !== null).length;
    return `${measured} of ${kc.length} KPIs have post-implementation measurements; ${improved} show improvement. ${data.tests.length} tests recorded (${passed} passed, ${failed} failed).`;
  })();

  const scopeBlocks = [...p(pd?.scope && `Scope: ${pd.scope}`), ...p(pd?.objectives && `Objectives: ${pd.objectives}`), ...p(pd?.constraints && `Constraints: ${pd.constraints}`), ...p(pd?.assumptions && `Initial assumptions (unverified): ${pd.assumptions}`)];
  const analysisBlocks: ReportBlock[] = [
      ...(data.findings.length ? [{ type: "table", head: ["Finding", "Status", "Evidence"], rows: data.findings.map((f) => [f.statement, STATUS_LABEL[f.status], evLabel(f.evidence_ids) || "—"]) } as ReportBlock] : []),
      ...data.analyses.filter((a) => a.kind === "pareto").flatMap((a) => {
        const items = ((a.data?.items ?? []) as { label: string; count: number | null }[]).filter((i) => typeof i.count === "number");
        const max = Math.max(1, ...items.map((i) => i.count as number));
        return items.length ? [{ type: "p", text: `Pareto analysis: ${a.title}` } as ReportBlock, { type: "bars", items: [...items].sort((x, y) => (y.count as number) - (x.count as number)).map((i) => ({ label: i.label, value: i.count as number, max })) } as ReportBlock] : [];
      }),
      ...data.analyses.filter((a) => a.kind === "gap").flatMap((a) => [{ type: "table", head: ["Measure", "Current", "Desired", "Gap"], rows: ((a.data?.rows ?? []) as any[]).map((r) => [r.measure, r.current, r.desired, r.gap ?? ""]) } as ReportBlock]),
      ...data.analyses.filter((a) => a.kind === "swot").flatMap((a) => [{ type: "kv", rows: (["strengths", "weaknesses", "opportunities", "threats"] as const).map((k) => [k[0].toUpperCase() + k.slice(1), ((a.data?.[k] ?? []) as string[]).join("; ") || "—"]) } as ReportBlock]),
  ];

  const sections: ReportSection[] = [
    { id: "project_info", title: "Project information", blocks: [{ type: "kv", rows: [
      ["Project", `${project.name} (${project.code})`], ["Organization", meta.organization ?? "Individual project"], ["Category", project.category],
      ["Priority", project.priority], ["Status", project.status], ["Current stage", `${STAGES[project.current_stage - 1].roman} — ${STAGES[project.current_stage - 1].name}`],
      ["Stages approved", `${approvedStages} of 8`], ["Start / target", `${fmtDate(project.start_date)} → ${fmtDate(project.target_date)}`],
      ["Team", data.members.map((m) => m.name).join(", ") || "—"],
    ] }] },
    { id: "executive_summary", title: "Executive summary", blocks: [
      ...p(pd?.problem_statement ? `Problem: ${pd.problem_statement}` : pd?.description ? `Problem as described: ${pd.description}` : null),
      ...(data.rootCauses.length ? [{ type: "p", text: `${data.rootCauses.length} root cause(s) were investigated; ${data.rootCauses.filter((r) => r.status === "confirmed_fact" || r.status === "evidence_supported").length} are supported by evidence or confirmed.` } as ReportBlock] : []),
      ...(selected ? [{ type: "p", text: `Selected solution: ${selected.title}${data.decision?.status === "approved" ? " (approved)" : " (not yet approved)"}.` } as ReportBlock] : []),
      { type: "p", text: outcomeSentence },
    ] },
    { id: "problem_identification", title: "Problem identification", blocks: (() => {
      const rows: [string, string][] = ([["What is happening", pd?.description], ["Where", pd?.location], ["Since when", pd?.started_on], ["How often", pd?.frequency],
        ["Who is affected", pd?.people_affected], ["Business impact", pd?.business_impact], ["Current performance", pd?.current_performance],
        ["Desired performance", pd?.desired_performance], ["Severity", pd?.severity], ["Previous attempts", pd?.previous_attempts]] as [string, string][]).filter(([, v]) => v);
      return rows.length ? [{ type: "kv", rows }] : [missing("Problem details")];
    })() },
    { id: "problem_statement", title: "Problem statement", blocks: pd?.problem_statement ? p(pd.problem_statement) : [missing("An approved, measurable problem statement")] },
    { id: "scope_objectives", title: "Scope and objectives", blocks: scopeBlocks.length ? scopeBlocks : [missing("Scope and objectives")] },
    { id: "data_methodology", title: "Data collection methodology", blocks: data.evidence.length ? [
      { type: "p", text: `${data.evidence.length} evidence item(s) were collected using the following methods:` },
      { type: "list", items: Object.entries(data.evidence.reduce((a: Record<string, number>, e) => ({ ...a, [e.kind]: (a[e.kind] ?? 0) + 1 }), {})).map(([k, n]) => `${k}: ${n}`) },
      { type: "p", text: `Reliability: ${Object.entries(data.evidence.reduce((a: Record<string, number>, e) => ({ ...a, [e.reliability]: (a[e.reliability] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(", ")}.` },
    ] : [missing("Evidence and data collection")] },
    { id: "evidence_summary", title: "Evidence summary", blocks: data.evidence.length ? [{ type: "table", head: ["Ref", "Evidence", "Source", "Date", "Reliability"],
      rows: data.evidence.map((e, i) => [`E-${i + 1}`, e.title, e.source || "—", fmtDate(e.source_date), e.reliability]) }] : [missing("Evidence")] },
    { id: "data_analysis", title: "Data analysis", blocks: analysisBlocks.length ? analysisBlocks : [missing("Findings and analysis")] },
    { id: "root_causes", title: "Root cause analysis", blocks: data.rootCauses.length ? [{ type: "table", head: ["Root cause", "Category", "Validation status", "Evidence"],
      rows: data.rootCauses.map((r) => [`${r.title}${r.description ? ` — ${r.description}` : ""}`, r.category, STATUS_LABEL[r.status], evLabel(r.evidence_ids) || "none"]) },
      { type: "p", text: "Causes marked as hypotheses or possible explanations have not been validated and should not be treated as established facts." }] : [missing("Root causes")] },
    { id: "diagrams", title: "Fishbone and Five Whys diagrams", blocks: (() => {
      const out: ReportBlock[] = [];
      for (const a of data.analyses.filter((x) => x.kind === "five_whys")) {
        out.push({ type: "p", text: `Five Whys: ${a.data?.problem ?? a.title}` }, { type: "list", items: ((a.data?.whys ?? []) as string[]).map((w, i) => `Why ${i + 1}: ${w}`) });
      }
      for (const a of data.analyses.filter((x) => x.kind === "fishbone")) {
        out.push({ type: "p", text: `Fishbone — effect: ${a.data?.effect ?? a.title}` }, { type: "table", head: ["Category", "Potential causes"], rows: ((a.data?.categories ?? []) as any[]).map((c) => [c.name, (c.causes ?? []).join("; ") || "—"]) });
      }
      return out.length ? out : [missing("Five Whys or fishbone diagrams")];
    })() },
    { id: "solutions", title: "Generated solutions", blocks: data.solutions.length ? [{ type: "table", head: ["Solution", "Category", "Cost", "Time", "Difficulty", "Status"],
      rows: data.solutions.map((s) => [s.title, s.category, s.estimated_cost || "—", s.expected_time || "—", s.difficulty, s.status]) }] : [missing("Candidate solutions")] },
    { id: "solution_comparison", title: "Solution comparison", blocks: (() => {
      if (!data.decision) return [missing("Weighted decision matrix")];
      const crit = data.decision.criteria as Criterion[];
      const ranked = computeMatrix(crit, data.solutions.filter((s) => s.status !== "rejected").map((s) => ({ id: s.id, title: s.title })), data.scores);
      if (!ranked.length) return [missing("Solution scores")];
      return [
        { type: "p", text: `Criteria and weights: ${crit.map((c) => `${c.label} ${c.weight}%`).join(", ")}. Scores use a 1–5 scale where 5 is most favourable.` },
        { type: "table", head: ["Solution", ...crit.map((c) => c.label), "Weighted score"], rows: ranked.map((r) => [r.title, ...crit.map((c) => String(r.breakdown[c.key] ?? "—")), r.complete ? `${r.total} / 5` : "incomplete"]) },
        { type: "bars", items: ranked.filter((r) => r.complete).map((r) => ({ label: r.title, value: r.total, max: 5 })) },
      ];
    })() },
    { id: "selected_solution", title: "Selected solution", blocks: selected ? [{ type: "kv", rows: ([["Solution", selected.title], ["What it is", selected.explanation], ["How it works", selected.how_it_works], ["Expected benefits", selected.expected_benefits], ["Estimated cost", selected.estimated_cost], ["Resources", selected.resources], ["Risks", selected.risks]] as [string, string][]).filter(([, v]) => v) }] : [missing("A selected solution")] },
    { id: "justification", title: "Decision justification", blocks: data.decision?.status === "approved" ? [...p(data.decision.justification), { type: "p", text: `Approved by ${nameOf(data.decision.approved_by)} on ${fmtDate(data.decision.approved_at?.slice(0, 10))}.` }] : [missing("An approved decision")] },
    { id: "implementation_plan", title: "Implementation plan", blocks: data.tasks.length ? [{ type: "table", head: ["Task", "Owner", "Start", "Deadline", "Status", "Progress"],
      rows: data.tasks.map((t) => [`${t.is_milestone ? "◆ " : ""}${t.title}`, nameOf(t.assignee_id), fmtDate(t.start_date), fmtDate(t.due_date), t.status.replace("_", " "), `${t.progress}%`]) }] : [missing("Implementation tasks")] },
    { id: "timeline", title: "Timeline and responsibilities", blocks: data.tasks.length ? [
      { type: "kv", rows: [["Planned start", fmtDate(data.tasks.map((t) => t.start_date).filter(Boolean).sort()[0])], ["Planned finish", fmtDate(data.tasks.map((t) => t.due_date).filter(Boolean).sort().at(-1))], ["Milestones", data.tasks.filter((t) => t.is_milestone).map((t) => `${t.title} (${fmtDate(t.due_date)})`).join("; ") || "—"]] },
      { type: "table", head: ["Person", "Responsible for (tasks)", "Accountable for (tasks)"], rows: [...new Set(data.tasks.flatMap((t) => [t.assignee_id, t.manager_id]).filter(Boolean))].map((id) => [nameOf(id), String(data.tasks.filter((t) => t.assignee_id === id).length), String(data.tasks.filter((t) => t.manager_id === id).length)]) },
    ] : [missing("Timeline")] },
    { id: "budget", title: "Budget and resources", blocks: totalBudget || totalActual || project.budget ? [{ type: "kv", rows: [
      ["Project budget", project.budget ? money(Number(project.budget)) : "Not set"], ["Planned task budget", totalBudget ? money(totalBudget) : "Not set"],
      ["Actual cost recorded", totalActual ? money(totalActual) : "Not yet recorded"], ["Variance", totalBudget && totalActual ? money(totalActual - totalBudget) : "—"],
    ] }] : [missing("Budget figures")] },
    { id: "testing_methodology", title: "Testing methodology", blocks: data.tests.length ? [{ type: "table", head: ["Test", "Method", "Expected"], rows: data.tests.map((t) => [t.name, t.method || "—", t.expected || "—"]) }] : [missing("Test plan")] },
    { id: "actual_results", title: "Actual results", blocks: [
      ...(data.tests.length ? [{ type: "table", head: ["Test", "Actual result", "Outcome", "Date"], rows: data.tests.map((t) => [t.name, t.actual || "—", t.outcome, fmtDate(t.tested_on)]) } as ReportBlock] : [missing("Test results")]),
      ...p(stage7.deviations && `Deviations from plan: ${stage7.deviations}`), ...p(stage7.problems && `Problems encountered: ${stage7.problems}`), ...p(stage7.feedback && `Employee feedback: ${stage7.feedback}`),
      ...(ai7 ? [{ type: "p", text: `AI-assisted assessment (advisory, reviewed by the team): ${String(ai7.verdict).replace(/_/g, " ")} — ${ai7.reasoning}` } as ReportBlock] : []),
    ] },
    { id: "kpi_comparison", title: "KPI comparison", blocks: kc.length ? [
      { type: "table", head: ["KPI", "Before", "After", "Target", "Change", "Assessment"], rows: kc.map((k) => [
        `${k.name}${k.unit ? ` (${k.unit})` : ""}`, k.before ?? "not measured", k.after ?? "not measured", k.target ?? "—", k.change === null ? "—" : (k.change > 0 ? "+" : "") + k.change,
        k.after === null ? "Awaiting results" : k.targetMet ? "Target met" : k.improved ? "Improved, target not met" : "Not improved"].map(String)) },
    ] : [missing("KPIs")] },
    { id: "risks_limitations", title: "Risks and limitations", blocks: [
      ...(data.risks.length ? [{ type: "table", head: ["Risk", "Likelihood", "Impact", "Score", "Mitigation", "Status"], rows: data.risks.map((r) => [r.title, String(r.likelihood), String(r.impact), String(r.likelihood * r.impact), r.mitigation || "—", r.status]) } as ReportBlock] : []),
      { type: "list", items: [
        ...(data.rootCauses.some((r) => r.status === "unverified_hypothesis" || r.status === "possible_explanation") ? ["Some root causes remain unverified hypotheses."] : []),
        ...(data.evidence.some((e) => e.reliability === "unverified" || e.reliability === "low") ? ["Some evidence is unverified or of low reliability."] : []),
        ...(!kc.some((k) => k.after !== null) ? ["No post-implementation KPI measurements have been recorded."] : []),
        ...(!data.tests.length ? ["The selected solution has not yet been tested."] : []),
        ...(data.decision && data.decision.status !== "approved" ? ["The solution decision has not been approved."] : []),
      ].concat(["Figures in this report come only from data recorded in the project."]) },
    ] },
    { id: "ci_recommendations", title: "Continuous improvement recommendations", blocks: data.reviews.length ? data.reviews.flatMap((r) => [
      { type: "kv", rows: ([["Review date", fmtDate(r.review_date)], ["KPI status", r.kpi_status.replace("_", " ")], ["Summary", r.summary], ["Lessons learned", r.lessons_learned], ["Preventive actions", r.preventive_actions], ["Opportunities", r.opportunities]] as [string, string][]).filter(([, v]) => v) } as ReportBlock,
    ]) : [missing("Improvement reviews")] },
    { id: "conclusion", title: "Conclusion", blocks: [{ type: "p", text: `${project.name} has completed ${approvedStages} of 8 problem-solving stages. ${outcomeSentence}` }] },
    { id: "appendices", title: "Supporting evidence and appendices", blocks: data.evidence.length ? data.evidence.map((e, i) => ({ type: "p", text: `E-${i + 1} ${e.title}: ${(e.summary || e.description || "No summary").slice(0, 1200)}` }) as ReportBlock) : [missing("Appendices")] },
  ];

  const allowed = REPORT_FORMATS[format].sections;
  return { meta: { ...meta, format }, sections: allowed === "all" ? sections : sections.filter((s) => allowed.includes(s.id)) };
}

/** Apply user edits from a stored version onto freshly assembled content (edits replace a section's text). */
export function mergeEdits(fresh: ReportContent, saved?: ReportContent | null): ReportContent {
  if (!saved) return fresh;
  const byId = new Map(saved.sections.map((s) => [s.id, s]));
  return { meta: { ...fresh.meta }, sections: fresh.sections.map((s) => ({ ...s, edited_text: byId.get(s.id)?.edited_text ?? null, hidden: byId.get(s.id)?.hidden ?? false })) };
}
