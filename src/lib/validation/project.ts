import { z } from "zod";

const text = (max = 5000) => z.string().trim().max(max).default("");
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal("").transform(() => null));

export const priority = z.enum(["low", "medium", "high", "critical"]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(200),
  organization_id: z.string().uuid().nullable().optional(),
  department_id: z.string().uuid().nullable().optional(),
  template_id: z.string().uuid().nullable().optional(),
  category: text(100),
  priority,
  description: text(),
  start_date: optDate,
  target_date: optDate,
  budget: z.coerce.number().nonnegative().nullable().optional(),
  member_emails: z.array(z.string().email()).max(25).default([]),
  problem: z.object({
    description: text(), location: text(500), started_on: text(200), people_affected: text(1000), frequency: text(200),
    business_impact: text(2000), previous_attempts: text(2000),
  }),
  outcome: z.object({
    desired_performance: text(2000), objectives: text(2000), target: text(500), constraints: text(2000), available_budget: text(200),
  }),
  preliminary_assessment: z.unknown().optional(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const problemDefinitionSchema = z.object({
  title: text(300), description: text(), location: text(500), started_on: text(200), frequency: text(200), people_affected: text(1000),
  business_impact: text(2000), current_performance: text(2000), desired_performance: text(2000), severity: priority,
  objectives: text(2000), scope: text(2000), assumptions: text(3000), previous_attempts: text(2000), constraints: text(2000),
  available_budget: text(200), problem_statement: text(3000),
}).partial();

export const evidenceSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300),
  kind: z.enum(["manual", "document", "spreadsheet", "image", "observation", "interview", "survey", "measurement"]),
  source: text(500), source_date: optDate, description: text(20000), category: text(100).transform((v) => v || "General"),
  reliability: z.enum(["unverified", "low", "medium", "high", "verified"]),
});

export const findingStatusSchema = z.enum(["confirmed_fact", "evidence_supported", "possible_explanation", "unverified_hypothesis", "missing_information"]);

export const rootCauseSchema = z.object({
  title: z.string().trim().min(1).max(300), description: text(4000), category: text(100).transform((v) => v || "Process"),
  status: findingStatusSchema, evidence_ids: z.array(z.string().uuid()).default([]), validation_notes: text(3000),
});

export const solutionSchema = z.object({
  title: z.string().trim().min(1).max(300), category: text(100), explanation: text(), how_it_works: text(),
  root_cause_ids: z.array(z.string().uuid()).default([]), expected_benefits: text(3000), estimated_cost: text(300),
  estimated_cost_value: z.coerce.number().nonnegative().nullable().optional(), resources: text(2000),
  difficulty: z.enum(["low", "medium", "high"]), expected_time: text(200), risks: text(3000), limitations: text(3000),
  dependencies: text(2000), success_measures: text(2000),
});

export const taskSchema = z.object({
  title: z.string().trim().min(1).max(300), description: text(), assignee_id: z.string().uuid().nullable().optional(),
  manager_id: z.string().uuid().nullable().optional(), start_date: optDate, due_date: optDate, is_milestone: z.boolean().default(false),
  status: z.enum(["todo", "in_progress", "blocked", "done"]).default("todo"), progress: z.coerce.number().int().min(0).max(100).default(0),
  budget: z.coerce.number().nonnegative().nullable().optional(), actual_cost: z.coerce.number().nonnegative().nullable().optional(),
  hours_logged: z.coerce.number().nonnegative().default(0), resources: text(2000), expected_outcome: text(2000),
  parent_id: z.string().uuid().nullable().optional(),
}).refine((t) => !t.start_date || !t.due_date || t.due_date >= t.start_date, { message: "Deadline must be after the start date", path: ["due_date"] });

export const riskSchema = z.object({
  title: z.string().trim().min(1).max(300), description: text(3000), likelihood: z.coerce.number().int().min(1).max(5),
  impact: z.coerce.number().int().min(1).max(5), mitigation: text(3000), contingency: text(3000),
  status: z.enum(["open", "mitigated", "occurred", "closed"]).default("open"), owner_id: z.string().uuid().nullable().optional(),
});

export const kpiSchema = z.object({
  name: z.string().trim().min(1).max(200), unit: text(50), direction: z.enum(["increase", "decrease"]),
  baseline: z.coerce.number().nullable().optional(), target: z.coerce.number().nullable().optional(),
});

export const measurementSchema = z.object({
  kpi_id: z.string().uuid(), measured_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), value: z.coerce.number(),
  phase: z.enum(["before", "during", "after"]), note: text(1000),
});

export const testResultSchema = z.object({
  name: z.string().trim().min(1).max(300), method: text(2000), expected: text(2000), actual: text(2000),
  outcome: z.enum(["pending", "passed", "failed", "inconclusive"]), tested_on: optDate, notes: text(3000),
  evidence_ids: z.array(z.string().uuid()).default([]),
});

export const reviewSchema = z.object({
  review_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), summary: text(4000),
  kpi_status: z.enum(["on_track", "at_risk", "deteriorating", "improved"]), lessons_learned: text(4000),
  preventive_actions: text(4000), opportunities: text(4000), next_review_date: optDate,
});

export const criteriaSchema = z.array(z.object({
  key: z.string().min(1).max(40), label: z.string().trim().min(1).max(100), weight: z.coerce.number().min(0).max(100),
  direction: z.enum(["benefit", "cost"]).default("benefit"),
})).min(1).max(12);
