export type StageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type StageDef = {
  n: StageNumber; roman: string; name: string; question: string; purpose: string; deliverable: string;
  completion: string[]; // human-readable completion conditions
};

export const STAGES: StageDef[] = [
  { n: 1, roman: "I", name: "Identify Problem", question: "What's going on?", purpose: "Understand and clearly define the problem.",
    deliverable: "Approved problem definition", completion: ["Problem title and description", "Current and desired performance", "Measurable problem statement", "Scope defined"] },
  { n: 2, roman: "II", name: "Gather Data", question: "What do we know?", purpose: "Collect relevant evidence and understand the current situation.",
    deliverable: "Evidence database and data collection report", completion: ["At least one evidence item", "Reliability rated for each item"] },
  { n: 3, roman: "III", name: "Analyse Data", question: "What are the root causes?", purpose: "Investigate the problem and identify the underlying reasons.",
    deliverable: "Root cause analysis report", completion: ["At least one analysis (Five Whys, fishbone, Pareto…)", "At least one root cause with a validation status"] },
  { n: 4, roman: "IV", name: "Generate Solutions", question: "What could we do?", purpose: "Generate several realistic ways to solve the identified problem.",
    deliverable: "Structured list of potential solutions", completion: ["At least two candidate solutions"] },
  { n: 5, roman: "V", name: "Select Solution", question: "What's the best thing to do?", purpose: "Make an informed decision about the most appropriate solution.",
    deliverable: "Approved solution selection and decision justification", completion: ["All solutions scored", "Decision approved by an authorized person"] },
  { n: 6, roman: "VI", name: "Plan Implementation", question: "How do we go about it?", purpose: "Convert the selected solution into a detailed execution plan.",
    deliverable: "Detailed implementation roadmap", completion: ["Tasks with owners and dates", "At least one KPI with baseline and target"] },
  { n: 7, roman: "VII", name: "Implement & Test", question: "Have we solved the problem?", purpose: "Execute the plan and determine whether the solution works.",
    deliverable: "Implementation and testing report", completion: ["Test results recorded", "After-implementation KPI measurements"] },
  { n: 8, roman: "VIII", name: "Continue to Improve", question: "Can we improve on what we have done?", purpose: "Ensure the improvement is sustainable and identify further opportunities.",
    deliverable: "Continuous improvement report", completion: ["At least one improvement review"] },
];

export const stageByNumber = (n: number) => STAGES.find((s) => s.n === n) ?? STAGES[0];
export const isStage = (n: unknown): n is StageNumber => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8;
