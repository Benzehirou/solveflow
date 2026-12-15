export type ReportBlock =
  | { type: "p"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "kv"; rows: [string, string][] }
  | { type: "bars"; items: { label: string; value: number; max: number; suffix?: string }[] }
  | { type: "missing"; text: string };

export type ReportSection = { id: string; title: string; blocks: ReportBlock[]; edited_text?: string | null; hidden?: boolean };

export type ReportMeta = {
  title: string; format: ReportFormat; project_code: string; project_name: string; organization: string | null;
  company_name: string | null; logo_url: string | null; author: string; report_date: string;
  approval: string | null; version: number;
};

export type ReportContent = { meta: ReportMeta; sections: ReportSection[] };

export type ReportFormat = "executive" | "detailed" | "management" | "implementation" | "root_cause" | "continuous_improvement";

export const REPORT_FORMATS: Record<ReportFormat, { label: string; sections: string[] | "all" }> = {
  detailed: { label: "Detailed technical report", sections: "all" },
  executive: { label: "Executive report", sections: ["project_info", "executive_summary", "problem_statement", "root_causes", "selected_solution", "justification", "kpi_comparison", "risks_limitations", "conclusion"] },
  management: { label: "Management report", sections: ["project_info", "executive_summary", "problem_identification", "problem_statement", "scope_objectives", "root_causes", "solution_comparison", "selected_solution", "justification", "implementation_plan", "timeline", "budget", "kpi_comparison", "risks_limitations", "conclusion"] },
  implementation: { label: "Implementation report", sections: ["project_info", "executive_summary", "selected_solution", "implementation_plan", "timeline", "budget", "testing_methodology", "actual_results", "kpi_comparison", "risks_limitations", "conclusion"] },
  root_cause: { label: "Root cause analysis report", sections: ["project_info", "executive_summary", "problem_identification", "problem_statement", "data_methodology", "evidence_summary", "data_analysis", "root_causes", "diagrams", "risks_limitations", "conclusion", "appendices"] },
  continuous_improvement: { label: "Continuous improvement report", sections: ["project_info", "executive_summary", "problem_statement", "selected_solution", "actual_results", "kpi_comparison", "ci_recommendations", "risks_limitations", "conclusion"] },
};
