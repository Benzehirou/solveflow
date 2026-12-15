import { describe, it, expect } from "vitest";
import { computeMatrix, sensitivity, validateCriteria, DEFAULT_CRITERIA, slugKey } from "@/lib/decision/matrix";

const crit = [{ key: "a", label: "A", weight: 60 }, { key: "b", label: "B", weight: 40 }];
const opts = [{ id: "x", title: "X" }, { id: "y", title: "Y" }];

describe("computeMatrix", () => {
  it("computes weighted totals on the 1–5 scale and ranks descending", () => {
    const r = computeMatrix(crit, opts, [
      { option_id: "x", criterion_key: "a", score: 5 }, { option_id: "x", criterion_key: "b", score: 1 },
      { option_id: "y", criterion_key: "a", score: 3 }, { option_id: "y", criterion_key: "b", score: 5 },
    ]);
    expect(r.map((o) => o.id)).toEqual(["y", "x"]);
    expect(r[0].total).toBe(3.8); // 3*0.6 + 5*0.4
    expect(r[1].total).toBe(3.4); // 5*0.6 + 1*0.4
    expect(r[0].percent).toBe(76);
  });
  it("marks options with missing scores as incomplete", () => {
    const r = computeMatrix(crit, opts, [{ option_id: "x", criterion_key: "a", score: 4 }]);
    expect(r.find((o) => o.id === "x")!.complete).toBe(false);
    expect(r.find((o) => o.id === "x")!.breakdown.b).toBeNull();
  });
  it("breaks ties alphabetically", () => {
    const r = computeMatrix([{ key: "a", label: "A", weight: 100 }], [{ id: "2", title: "Beta" }, { id: "1", title: "Alpha" }], [{ option_id: "1", criterion_key: "a", score: 3 }, { option_id: "2", criterion_key: "a", score: 3 }]);
    expect(r.map((o) => o.title)).toEqual(["Alpha", "Beta"]);
  });
  it("clamps scores to 1–5", () => {
    const r = computeMatrix([{ key: "a", label: "A", weight: 100 }], [{ id: "x", title: "X" }], [{ option_id: "x", criterion_key: "a", score: 9 }]);
    expect(r[0].total).toBe(5);
    expect(r[0].percent).toBe(100);
  });
});

describe("validateCriteria", () => {
  it("accepts the defaults (sum 100)", () => expect(validateCriteria(DEFAULT_CRITERIA)).toBeNull());
  it("rejects weights that do not sum to 100", () => expect(validateCriteria([{ key: "a", label: "A", weight: 50 }])).toMatch(/100/));
  it("rejects duplicate keys", () => expect(validateCriteria([{ key: "a", label: "A", weight: 50 }, { key: "a", label: "B", weight: 50 }])).toMatch(/unique/));
  it("rejects empty list", () => expect(validateCriteria([])).toMatch(/at least one/));
});

describe("sensitivity", () => {
  it("reports a stable leader when one option dominates", () => {
    const scores = ["a", "b"].flatMap((k) => [{ option_id: "x", criterion_key: k, score: 5 }, { option_id: "y", criterion_key: k, score: 2 }]);
    expect(sensitivity(crit, opts, scores).every((s) => s.stable)).toBe(true);
  });
  it("detects a leader change when weights shift", () => {
    const c = [{ key: "a", label: "A", weight: 50 }, { key: "b", label: "B", weight: 50 }];
    const scores = [
      { option_id: "x", criterion_key: "a", score: 5 }, { option_id: "x", criterion_key: "b", score: 2 },
      { option_id: "y", criterion_key: "a", score: 2 }, { option_id: "y", criterion_key: "b", score: 4.8 },
    ];
    const s = sensitivity(c, opts, scores);
    expect(s.some((x) => !x.stable)).toBe(true);
  });
  it("returns nothing with fewer than two complete options", () => expect(sensitivity(crit, opts, [])).toEqual([]));
});

it("slugKey makes safe keys", () => expect(slugKey("Customer Impact (%)")).toBe("customer_impact"));
