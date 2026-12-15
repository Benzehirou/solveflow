// System project templates. These guide an investigation; they never assert conclusions.
// `npm run gen:templates` writes supabase/migrations/*_system_templates.sql from this file.

export type TemplateContent = {
  questions: string[];
  kpis: string[];
  tools: string[];
  data_collection: string[];
  root_cause_categories: string[];
  criteria: { key: string; label: string; weight: number; direction: "benefit" | "cost" }[];
};

export type SystemTemplate = { slug: string; name: string; category: string; description: string; content: TemplateContent };

const DEFAULT_CRITERIA: TemplateContent["criteria"] = [
  { key: "effectiveness", label: "Expected effectiveness", weight: 30, direction: "benefit" },
  { key: "cost", label: "Cost", weight: 20, direction: "cost" },
  { key: "feasibility", label: "Feasibility", weight: 20, direction: "benefit" },
  { key: "time", label: "Implementation time", weight: 15, direction: "cost" },
  { key: "risk", label: "Risk", weight: 15, direction: "cost" },
];
const SIX_M = ["People", "Process", "Equipment", "Materials", "Measurement", "Environment"];
const SERVICE_8P = ["People", "Process", "Policies", "Place", "Product", "Price", "Promotion", "Physical evidence"];

function t(slug: string, name: string, category: string, description: string, c: Partial<TemplateContent>): SystemTemplate {
  return {
    slug, name, category, description,
    content: {
      questions: c.questions ?? [],
      kpis: c.kpis ?? [],
      tools: c.tools ?? ["five_whys", "fishbone", "pareto", "gap"],
      data_collection: c.data_collection ?? [],
      root_cause_categories: c.root_cause_categories ?? SIX_M,
      criteria: c.criteria ?? DEFAULT_CRITERIA,
    },
  };
}

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  t("general", "General business problem solving", "General", "A flexible eight-stage investigation for any business problem.", {
    questions: ["What exactly is happening, and how do you know?", "When did it start and how often does it occur?", "Who is affected and how?", "What would success look like in measurable terms?"],
    kpis: ["Problem occurrence rate", "Cost of the problem per month", "Time to resolve"],
    data_collection: ["Incident or complaint logs", "Interviews with affected staff", "Process documentation", "Relevant financial figures"],
    tools: ["five_whys", "fishbone", "pareto", "gap", "swot"],
  }),
  t("operational-efficiency", "Operational efficiency", "Operations", "Find and remove waste, bottlenecks and rework in a process.", {
    questions: ["Which process step takes the longest?", "Where does work wait or get reworked?", "What is the current throughput versus capacity?"],
    kpis: ["Cycle time", "Throughput per day", "First-pass yield", "Cost per unit"],
    data_collection: ["Process timing observations", "System timestamps", "Rework logs", "Staffing schedules"],
    tools: ["process_map", "pareto", "five_whys", "fishbone", "trend"],
  }),
  t("customer-complaints", "Customer complaints", "Customer", "Reduce complaint volume by finding what really drives dissatisfaction.", {
    questions: ["What are customers complaining about most?", "Which channel, product or team receives most complaints?", "Has complaint volume changed recently?"],
    kpis: ["Complaints per 1,000 orders", "Complaint resolution time", "Repeat complaint rate", "CSAT"],
    data_collection: ["Complaint log export (CSV)", "Customer survey results", "Call recordings sample", "Refund records"],
    root_cause_categories: SERVICE_8P,
  }),
  t("delivery-delays", "Delivery delays", "Operations", "Improve on-time delivery performance.", {
    questions: ["What percentage of deliveries are late, and by how much?", "Where in the chain does the delay occur?", "Are delays concentrated by route, carrier, product or day?"],
    kpis: ["On-time delivery %", "Average delay (hours)", "Order-to-dispatch time"],
    data_collection: ["Order and dispatch timestamps", "Carrier performance reports", "Warehouse picking times"],
    tools: ["process_map", "pareto", "trend", "fishbone", "five_whys"],
  }),
  t("employee-productivity", "Employee productivity", "People", "Understand and improve team output without guessing at causes.", {
    questions: ["How is productivity currently measured?", "Which teams or roles are affected?", "What changed around the time productivity dropped?"],
    kpis: ["Output per FTE", "Utilisation %", "Absenteeism rate", "Overtime hours"],
    data_collection: ["Workload data", "Employee survey", "Manager interviews", "Tooling and system downtime logs"],
    root_cause_categories: ["People", "Process", "Tools", "Management", "Environment", "Measurement"],
  }),
  t("quality-management", "Quality management", "Quality", "Reduce defects and non-conformances.", {
    questions: ["What defects occur most frequently?", "At which process step are defects introduced?", "How are defects detected today?"],
    kpis: ["Defect rate (ppm)", "First-pass yield", "Cost of poor quality"],
    data_collection: ["Inspection records", "Non-conformance reports", "Customer returns"],
    tools: ["pareto", "fishbone", "five_whys", "trend", "process_map"],
  }),
  t("cost-reduction", "Cost reduction", "Finance", "Reduce costs while protecting quality and service.", {
    questions: ["Which cost categories have grown fastest?", "Which costs are fixed versus variable?", "Where could spending be avoided without harming customers?"],
    kpis: ["Total operating cost", "Cost per unit / per customer", "Cost as % of revenue"],
    data_collection: ["General ledger by cost centre", "Supplier invoices", "Headcount and overtime"],
    tools: ["pareto", "gap", "trend", "five_whys"],
    root_cause_categories: ["Suppliers", "Process", "People", "Technology", "Policy", "Volume"],
  }),
  t("revenue-improvement", "Revenue improvement", "Sales", "Find the real drivers behind flat or falling revenue.", {
    questions: ["Is the issue volume, price, mix or retention?", "Which segments or products are declining?", "What do lost customers say?"],
    kpis: ["Revenue by segment", "Average order value", "Customer retention rate", "Conversion rate"],
    data_collection: ["Sales by product/segment/month", "CRM pipeline export", "Churn interviews"],
    tools: ["trend", "pareto", "gap", "swot", "five_whys"],
    root_cause_categories: ["Market", "Product", "Price", "Sales process", "Customer experience", "Competition"],
  }),
  t("sales-performance", "Sales performance", "Sales", "Improve sales team results with evidence, not anecdotes.", {
    questions: ["Where in the funnel are deals lost?", "How does performance vary between reps or regions?", "Has the sales process changed?"],
    kpis: ["Win rate", "Pipeline coverage", "Sales cycle length", "Quota attainment"],
    data_collection: ["CRM opportunity data", "Win/loss reviews", "Activity metrics"],
    tools: ["process_map", "pareto", "trend", "fishbone"],
    root_cause_categories: ["People", "Process", "Product", "Pricing", "Leads", "Tools"],
  }),
  t("human-resources", "Human resources", "People", "Address turnover, hiring or engagement problems.", {
    questions: ["Which roles or teams have the highest turnover?", "What do exit interviews say?", "How long does hiring take?"],
    kpis: ["Voluntary turnover %", "Time to hire", "Engagement score", "Absence rate"],
    data_collection: ["HRIS turnover export", "Exit interview notes", "Engagement survey"],
    root_cause_categories: ["Leadership", "Pay & benefits", "Workload", "Career growth", "Culture", "Recruitment"],
  }),
  t("customer-satisfaction", "Customer satisfaction", "Customer", "Raise satisfaction and loyalty scores.", {
    questions: ["Which touchpoints score lowest?", "Which customer segments are least satisfied?", "What has changed recently in the customer journey?"],
    kpis: ["CSAT", "NPS", "Customer effort score", "Retention rate"],
    data_collection: ["Survey results", "Support tickets", "Journey mapping workshops"],
    tools: ["process_map", "pareto", "gap", "fishbone"],
    root_cause_categories: SERVICE_8P,
  }),
  t("manufacturing-defects", "Manufacturing defects", "Quality", "Investigate production defects systematically.", {
    questions: ["Which defect types dominate?", "Do defects correlate with a shift, machine, material lot or operator?", "When was the process last changed?"],
    kpis: ["Defects per million", "Scrap rate", "Rework hours", "OEE"],
    data_collection: ["Production logs", "Machine maintenance records", "Material lot records", "Inspection data"],
    tools: ["pareto", "fishbone", "five_whys", "trend"],
  }),
  t("supply-chain", "Supply chain problems", "Operations", "Resolve stock-outs, supplier issues and lead-time variability.", {
    questions: ["Which items stock out most?", "Which suppliers miss lead times?", "How accurate is demand forecasting?"],
    kpis: ["Fill rate", "Supplier on-time %", "Inventory turns", "Forecast accuracy"],
    data_collection: ["Purchase order history", "Inventory snapshots", "Forecast vs actual"],
    root_cause_categories: ["Suppliers", "Forecasting", "Inventory policy", "Logistics", "Systems", "People"],
  }),
  t("project-delays", "Project delays", "Projects", "Understand why projects slip and bring them back on schedule.", {
    questions: ["Which milestones slipped and by how much?", "Were scope, resources or dependencies the issue?", "How are estimates produced?"],
    kpis: ["Schedule variance", "Milestones on time %", "Scope change count"],
    data_collection: ["Project plans (baseline vs actual)", "Change requests", "Team interviews"],
    root_cause_categories: ["Scope", "Resources", "Estimation", "Dependencies", "Governance", "Communication"],
  }),
  t("it-problems", "Technology and IT problems", "Technology", "Investigate recurring incidents, outages or poor system adoption.", {
    questions: ["Which systems generate most incidents?", "What is the user impact?", "Are incidents linked to changes or releases?"],
    kpis: ["Incidents per month", "MTTR", "Availability %", "User adoption rate"],
    data_collection: ["Incident tickets", "Change logs", "Monitoring data", "User surveys"],
    root_cause_categories: ["Software", "Infrastructure", "Process", "People", "Vendors", "Security"],
  }),
  t("process-improvement", "Process improvement", "Operations", "Redesign a process for speed, quality and cost.", {
    questions: ["What are the process steps today?", "Which steps add value for the customer?", "Where are hand-offs and approvals?"],
    kpis: ["Cycle time", "Steps per process", "Error rate", "Cost per transaction"],
    data_collection: ["Process walk-through observations", "System timestamps", "Staff interviews"],
    tools: ["process_map", "five_whys", "pareto", "gap"],
  }),
];
