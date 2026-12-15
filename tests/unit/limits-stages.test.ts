import { describe, it, expect } from "vitest";
import { withinLimit, formatLimit, monthStart, UNLIMITED } from "@/lib/billing/plans";
import { stageChecks, isStageReady } from "@/lib/stage-completion";
import { STAGES } from "@/lib/stages";

const blank = { problem: {}, evidence: [], analyses: [], rootCauses: [], solutions: [], decision: null, tasks: [], kpis: [], measurements: [], tests: [], reviews: [] };

describe("plan limits", () => {
  it("enforces finite limits", () => { expect(withinLimit(1, 1)).toBe(false); expect(withinLimit(0, 1)).toBe(true); });
  it("treats -1 as unlimited", () => { expect(withinLimit(1e9, UNLIMITED)).toBe(true); expect(formatLimit(-1)).toBe("Unlimited"); });
  it("monthStart is the first of the month in UTC", () => expect(monthStart(new Date("2026-12-14T15:00:00Z"))).toBe("2026-12-01T00:00:00.000Z"));
});

describe("methodology", () => {
  it("has exactly eight stages in the required order", () => {
    expect(STAGES.map((s) => s.name)).toEqual(["Identify Problem", "Gather Data", "Analyse Data", "Generate Solutions", "Select Solution", "Plan Implementation", "Implement & Test", "Continue to Improve"]);
    expect(STAGES[0].question).toBe("What's going on?");
  });
  it("no stage is complete with no data", () => { for (const s of STAGES) expect(isStageReady(s.n, blank)).toBe(false); });
  it("stage 2 requires every evidence item to be rated", () => {
    expect(isStageReady(2, { ...blank, evidence: [{ reliability: "high" }, { reliability: "unverified" }] })).toBe(false);
    expect(isStageReady(2, { ...blank, evidence: [{ reliability: "high" }] })).toBe(true);
  });
  it("stage 4 requires two non-rejected solutions", () => {
    expect(isStageReady(4, { ...blank, solutions: [{ status: "proposed" }, { status: "rejected" }] })).toBe(false);
    expect(isStageReady(4, { ...blank, solutions: [{ status: "proposed" }, { status: "favorite" }] })).toBe(true);
  });
  it("stage 5 requires an approved decision", () => {
    expect(isStageReady(5, { ...blank, decision: { status: "pending" } })).toBe(false);
    expect(stageChecks(5, { ...blank, solutions: [{ status: "selected" }], decision: { status: "approved", selected_option_id: "x" } }).every((c) => c.met)).toBe(true);
  });
});
