/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
export type Access = "manage" | "edit" | "view";
export type Person = { id: string; name: string; email: string; role?: string };

export type WorkspaceData = {
  project: Row; problem: Row; stages: Row[]; evidence: Row[]; findings: Row[]; analyses: Row[]; rootCauses: Row[];
  solutions: Row[]; decision: Row | null; scores: Row[]; tasks: Row[]; deps: Row[]; risks: Row[]; kpis: Row[]; measurements: Row[];
  tests: Row[]; reviews: Row[]; approvals: Row[]; recommendations: Row[]; messages: Row[]; comments: Row[]; activity: Row[];
  people: Person[]; members: Row[]; template: Row | null; requireApproval: boolean;
};

export type StageProps = { data: WorkspaceData; access: Access; userId: string };
