// Weighted decision matrix. Scores are 1–5 where 5 is always the most favourable outcome
// (for "cost"-direction criteria, 5 = lowest cost / lowest risk / fastest).

export type Criterion = { key: string; label: string; weight: number; direction?: "benefit" | "cost" };
export type Option = { id: string; title: string };
export type Score = { option_id: string; criterion_key: string; score: number };

export type RankedOption = { id: string; title: string; total: number; percent: number; complete: boolean; breakdown: Record<string, number | null> };

export function weightsTotal(criteria: Criterion[]) { return criteria.reduce((a, c) => a + (Number(c.weight) || 0), 0); }

export function validateCriteria(criteria: Criterion[]): string | null {
  if (!criteria.length) return "Add at least one criterion.";
  if (criteria.some((c) => !c.key || !c.label.trim())) return "Every criterion needs a name.";
  if (new Set(criteria.map((c) => c.key)).size !== criteria.length) return "Criterion names must be unique.";
  if (criteria.some((c) => c.weight < 0 || c.weight > 100)) return "Weights must be between 0 and 100.";
  if (Math.round(weightsTotal(criteria)) !== 100) return `Weights must add up to 100% (currently ${weightsTotal(criteria)}%).`;
  return null;
}

/** Weighted total on the 1–5 scale and as a percentage of the maximum (5). Missing scores mark the option incomplete. */
export function computeMatrix(criteria: Criterion[], options: Option[], scores: Score[]): RankedOption[] {
  const wt = weightsTotal(criteria) || 1;
  const idx = new Map(scores.map((s) => [`${s.option_id}::${s.criterion_key}`, s.score]));
  return options
    .map((o) => {
      let total = 0;
      let complete = true;
      const breakdown: Record<string, number | null> = {};
      for (const c of criteria) {
        const s = idx.get(`${o.id}::${c.key}`);
        if (s === undefined) { complete = false; breakdown[c.key] = null; continue; }
        const clamped = Math.min(5, Math.max(1, s));
        breakdown[c.key] = clamped;
        total += (clamped * c.weight) / wt;
      }
      return { id: o.id, title: o.title, total: round(total, 2), percent: round((total / 5) * 100, 1), complete, breakdown };
    })
    .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
}

export type Sensitivity = { criterion: string; label: string; leaderAtMinus: string | null; leaderAtPlus: string | null; stable: boolean };

/**
 * One-at-a-time sensitivity: shift each criterion's weight by ±delta points (redistributing proportionally
 * across the others) and report whether the leading option changes.
 */
export function sensitivity(criteria: Criterion[], options: Option[], scores: Score[], delta = 10): Sensitivity[] {
  const base = computeMatrix(criteria, options, scores).filter((r) => r.complete);
  if (base.length < 2) return [];
  const leader = base[0].id;
  return criteria.map((c) => {
    const at = (d: number) => {
      const target = Math.min(100, Math.max(0, c.weight + d));
      const others = criteria.filter((x) => x.key !== c.key);
      const othersTotal = weightsTotal(others) || 1;
      const remaining = 100 - target;
      const shifted = criteria.map((x) => x.key === c.key ? { ...x, weight: target } : { ...x, weight: (x.weight / othersTotal) * remaining });
      return computeMatrix(shifted, options, scores).filter((r) => r.complete)[0]?.id ?? null;
    };
    const minus = at(-delta), plus = at(delta);
    return { criterion: c.key, label: c.label, leaderAtMinus: minus, leaderAtPlus: plus, stable: minus === leader && plus === leader };
  });
}

function round(n: number, d: number) { const f = 10 ** d; return Math.round(n * f) / f; }

export const DEFAULT_CRITERIA: Criterion[] = [
  { key: "effectiveness", label: "Expected effectiveness", weight: 30, direction: "benefit" },
  { key: "cost", label: "Cost", weight: 20, direction: "cost" },
  { key: "feasibility", label: "Feasibility", weight: 20, direction: "benefit" },
  { key: "time", label: "Implementation time", weight: 15, direction: "cost" },
  { key: "risk", label: "Risk", weight: 15, direction: "cost" },
];

export function slugKey(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "criterion";
}
