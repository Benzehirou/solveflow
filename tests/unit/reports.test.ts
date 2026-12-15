import { describe, it, expect } from "vitest";
import { assembleReport, kpiComparison, mergeEdits, type ReportData } from "@/lib/reports/assemble";
import { REPORT_FORMATS } from "@/lib/reports/types";

const empty: ReportData = {
  project: { id: "p", code: "SF-1", name: "Late deliveries", status: "active", priority: "high", current_stage: 1, created_at: "2026-01-01T00:00:00Z" },
  problem: {}, stages: [], evidence: [], findings: [], analyses: [], rootCauses: [], solutions: [], decision: null, scores: [], tasks: [], risks: [],
  kpis: [], measurements: [], tests: [], reviews: [], members: [], stageApprovals: [],
};
const meta = { title: "R", project_code: "SF-1", project_name: "Late deliveries", organization: null, company_name: null, logo_url: null, author: "A", report_date: "1 Jan 2026", approval: null, version: 1 };

describe("assembleReport", () => {
  it("flags missing data explicitly instead of inventing content", () => {
    const r = assembleReport(empty, "detailed", meta);
    const missing = r.sections.flatMap((s) => s.blocks).filter((b) => b.type === "missing");
    expect(missing.length).toBeGreaterThan(5);
    const rc = r.sections.find((s) => s.id === "root_causes")!;
    expect(rc.blocks.some((b) => b.type === "missing")).toBe(true);
  });
  it("respects each format's section list", () => {
    for (const [f, def] of Object.entries(REPORT_FORMATS)) {
      const r = assembleReport(empty, f as keyof typeof REPORT_FORMATS, meta);
      if (def.sections !== "all") expect(r.sections.map((s) => s.id).sort()).toEqual([...def.sections].sort());
    }
  });
  // 25 required sections = cover page (rendered from meta by the view/PDF/DOCX renderers) + 24 content sections.
  it("detailed report has all 24 content sections", () => expect(assembleReport(empty, "detailed", meta).sections.length).toBe(24));
});

describe("kpiComparison", () => {
  it("uses the latest before/after measurements and direction", () => {
    const [k] = kpiComparison([{ id: "k", name: "Late %", baseline: 20, target: 5, direction: "decrease" }], [
      { kpi_id: "k", measured_on: "2026-01-01", value: 18, phase: "before" }, { kpi_id: "k", measured_on: "2026-03-01", value: 7, phase: "after" },
    ]);
    expect(k.before).toBe(18);
    expect(k.after).toBe(7);
    expect(k.improved).toBe(true);
  });
  it("returns null change when no after measurement exists", () => {
    const [k] = kpiComparison([{ id: "k", name: "x", baseline: 1, target: 2, direction: "increase" }], []);
    expect(k.change).toBeNull();
  });
});

describe("mergeEdits", () => {
  it("layers saved edits and hidden flags onto fresh content", () => {
    const fresh = assembleReport(empty, "executive", meta);
    const saved = { ...fresh, sections: fresh.sections.map((s) => s.id === "conclusion" ? { ...s, edited_text: "Edited", hidden: false } : s.id === "risks_limitations" ? { ...s, hidden: true } : s) };
    const m = mergeEdits(fresh, saved);
    expect(m.sections.find((s) => s.id === "conclusion")!.edited_text).toBe("Edited");
    expect(m.sections.find((s) => s.id === "risks_limitations")!.hidden).toBe(true);
  });
});
