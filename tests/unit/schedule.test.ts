import { describe, it, expect } from "vitest";
import { schedule, addDays, wouldCreateCycle } from "@/lib/planning/schedule";

describe("schedule", () => {
  it("starts dependants the day after their latest dependency ends", () => {
    const r = schedule([
      { ref: "T1", duration_days: 3, depends_on: [] },
      { ref: "T2", duration_days: 2, depends_on: [] },
      { ref: "T3", duration_days: 1, depends_on: ["T1", "T2"] },
    ], "2026-01-05");
    expect(r.find((t) => t.ref === "T1")).toEqual({ ref: "T1", start: "2026-01-05", end: "2026-01-07" });
    expect(r.find((t) => t.ref === "T3")).toEqual({ ref: "T3", start: "2026-01-08", end: "2026-01-08" });
  });
  it("ignores unknown dependencies", () => {
    expect(schedule([{ ref: "A", duration_days: 1, depends_on: ["ghost"] }], "2026-02-01")[0].start).toBe("2026-02-01");
  });
  it("throws on circular dependencies", () => {
    expect(() => schedule([{ ref: "A", duration_days: 1, depends_on: ["B"] }, { ref: "B", duration_days: 1, depends_on: ["A"] }], "2026-01-01")).toThrow(/Circular/);
  });
  it("addDays crosses month boundaries in UTC", () => expect(addDays("2026-01-31", 1)).toBe("2026-02-01"));
});

describe("wouldCreateCycle", () => {
  const edges = [{ task_id: "b", depends_on_id: "a" }, { task_id: "c", depends_on_id: "b" }];
  it("detects indirect cycles", () => expect(wouldCreateCycle(edges, "a", "c")).toBe(true));
  it("detects self-dependency", () => expect(wouldCreateCycle(edges, "a", "a")).toBe(true));
  it("allows valid edges", () => expect(wouldCreateCycle(edges, "c", "a")).toBe(false));
});
