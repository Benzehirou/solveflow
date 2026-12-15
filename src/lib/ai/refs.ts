import type { Proposal } from "./schemas";

export type Maps = { evidence: Map<string, string>; solutions: Map<string, string>; rootCauses: Map<string, string>; criteria: Set<string> };

/** Map model-facing labels (E-1, S-2, R-3) back to real IDs and drop anything the model invented. */
export function resolveRefs(labels: string[], map: Map<string, string>): string[] {
  return [...new Set(labels.map((l) => map.get(l.trim().toUpperCase())).filter((v): v is string => Boolean(v)))];
}

export function mapProposal(p: Proposal, maps: Maps): Proposal {
  switch (p.kind) {
    case "root_causes":
      // The AI may never present a root cause as a confirmed fact — only a human can confirm it.
      return { ...p, root_causes: p.root_causes.map((rc) => ({ ...rc, status: rc.status === "confirmed_fact" ? "evidence_supported" as const : rc.status, evidence_refs: resolveRefs(rc.evidence_refs, maps.evidence) })) };
    case "scores": {
      const scores = p.scores
        .map((s) => ({ ...s, option_id: maps.solutions.get(s.option_id.trim().toUpperCase()) ?? "" }))
        .filter((s) => s.option_id && maps.criteria.has(s.criterion_key));
      const rec = p.recommended_option_id ? maps.solutions.get(p.recommended_option_id.trim().toUpperCase()) ?? null : null;
      return { ...p, scores, recommended_option_id: rec };
    }
    case "solutions":
      return { ...p, solutions: p.solutions.map((s) => ({ ...s, root_causes_addressed: resolveRefs(s.root_causes_addressed, maps.rootCauses) })) };
    default:
      return p;
  }
}
