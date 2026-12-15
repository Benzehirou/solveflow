import { Brain, FileSearch, GitBranch, Scale, ListChecks, LineChart, FileText, ShieldCheck, Users, Building2, Factory, HeartPulse, ShoppingBag, Truck, GraduationCap, Landmark, Laptop, Hotel } from "lucide-react";

export const AI_CAPABILITIES = [
  { icon: Brain, title: "Understands the whole project", body: "Every answer draws on the problem definition, evidence, analysis and decisions already saved — not just the last message." },
  { icon: FileSearch, title: "Reads your evidence", body: "Upload PDFs, Word, Excel, CSV and text. The AI summarises documents, extracts figures and flags conflicting or unreliable data." },
  { icon: GitBranch, title: "Finds root causes, honestly", body: "Five Whys, fishbone and Pareto drafts with every cause labelled: confirmed fact, evidence-supported, or unverified hypothesis." },
  { icon: Scale, title: "Supports decisions", body: "Weighted decision matrices, trade-off explanations and sensitivity checks. The AI advises; authorized people decide." },
  { icon: ListChecks, title: "Plans the work", body: "Turns an approved solution into tasks, dependencies, risks, contingencies and KPIs — with assumptions stated." },
  { icon: LineChart, title: "Checks the results", body: "Compares expected and actual KPI performance and never claims success without recorded measurements." },
];

export const FEATURES = [
  { id: "stages", icon: GitBranch, title: "Eight-stage problem-solving workspace", body: "A guided, three-panel workspace that always shows where you are, what is done, what is missing and what to do next." },
  { id: "evidence", icon: FileSearch, title: "Evidence library", body: "Every item has a source, date, category, reliability rating and links to the findings it supports." },
  { id: "analysis", icon: Brain, title: "Interactive analysis tools", body: "Five Whys builder, fishbone diagrams, Pareto charts, gap and SWOT analysis, process maps and trend charts — all editable and saved." },
  { id: "decisions", icon: Scale, title: "Decision Intelligence Center", body: "Define options and criteria, weight them, score them 1–5, record stakeholder views and assumptions, and test sensitivity before approving." },
  { id: "planning", icon: ListChecks, title: "Implementation management", body: "Task list, Kanban board, Gantt timeline, calendar, responsibility matrix, risk register and budget tracking." },
  { id: "kpis", icon: LineChart, title: "KPI tracking", body: "Baselines, targets and measurements over time, with before-and-after comparison and deterioration alerts." },
  { id: "reports", icon: FileText, title: "Board-ready reports", body: "Executive, management, implementation, root-cause and continuous-improvement reports exported to PDF and Word, built only from verified project data." },
  { id: "teams", icon: Users, title: "Teams, roles and approvals", body: "Organizations, departments, role-based permissions, stage approvals, comments, mentions and notifications." },
  { id: "security", icon: ShieldCheck, title: "Security by design", body: "Database-level row security, private file storage, audit logs, prompt-injection safeguards and human approval for important decisions." },
];

export const INDUSTRIES = [
  { icon: Factory, name: "Manufacturing", examples: "Defect rates, scrap, OEE, supplier quality" },
  { icon: Truck, name: "Logistics & supply chain", examples: "Late deliveries, stock-outs, lead-time variability" },
  { icon: ShoppingBag, name: "Retail & e-commerce", examples: "Returns, complaints, conversion, shrinkage" },
  { icon: HeartPulse, name: "Healthcare", examples: "Waiting times, patient experience, process errors" },
  { icon: Landmark, name: "Financial services", examples: "Processing backlogs, compliance findings, churn" },
  { icon: Laptop, name: "Technology & IT", examples: "Incidents, outages, adoption, delivery delays" },
  { icon: Hotel, name: "Hospitality", examples: "Guest satisfaction, staff turnover, service speed" },
  { icon: Building2, name: "Professional services", examples: "Utilisation, project overruns, client retention" },
  { icon: GraduationCap, name: "Education", examples: "Student outcomes, admissions, operational efficiency" },
];

export const FAQ = [
  { q: "Do I need management or consulting experience?", a: "No. The AI asks plain-language questions and explains each tool as you use it. Experienced managers can skip straight to the tools they need." },
  { q: "Will the AI make decisions for my company?", a: "No. The AI proposes, explains and scores. Every significant step — applying suggestions, approving stages and choosing a solution — requires a person with the right permissions." },
  { q: "Does the AI invent numbers?", a: "It is instructed and constrained not to. It works only from data saved in your project, labels uncertainty, and reports list anything that is missing or unverified." },
  { q: "Is our data kept separate from other companies?", a: "Yes. Every query is restricted by database row-level security to projects you are allowed to see, files are stored privately, and AI context is built only from the current project." },
  { q: "Which file types can I upload?", a: "PDF, Word (DOCX), Excel (XLSX), CSV, plain text, PNG and JPG. Text is extracted automatically for search and AI analysis." },
  { q: "Can I export reports?", a: "Yes — PDF and Word, printable layouts, and secure expiring share links. You can review and edit every section before exporting." },
];
