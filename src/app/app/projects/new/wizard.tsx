"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, FileUp, Sparkles, Trash2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Field, Input, Select, Textarea, Badge } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/client";
import { createProject, preliminaryAssessment } from "@/server/actions/projects";
import { cn } from "@/lib/utils";

type Template = { id: string; name: string; category: string; description: string; is_system: boolean; content: { questions: string[]; kpis: string[] } };
const STEPS = ["Project information", "Problem description", "Desired outcome", "Supporting files", "AI preliminary assessment", "Create project"];
type Assessment = { summary: string; problem_type: string; likely_areas_to_investigate: string[]; clarifying_questions: string[]; suggested_kpis: string[]; missing_information: string[]; confidence: string };

export function ProjectWizard({ orgs, departments, templates, initialTemplate, ownerName }: { orgs: { id: string; name: string }[]; departments: { id: string; name: string; organization_id: string }[]; templates: Template[]; initialTemplate?: string; ownerName: string }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [files, setFiles] = React.useState<File[]>([]);
  const [assessment, setAssessment] = React.useState<Assessment | null>(null);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [f, setF] = React.useState({
    name: "", organization_id: orgs[0]?.id ?? "", department_id: "", template_id: templates.find((t) => t.id === initialTemplate)?.id ?? "",
    category: "", priority: "medium", description: "", start_date: new Date().toISOString().slice(0, 10), target_date: "", budget: "", members: "",
    p_description: "", p_location: "", p_started_on: "", p_people_affected: "", p_frequency: "", p_business_impact: "", p_previous_attempts: "",
    o_desired: "", o_objectives: "", o_target: "", o_constraints: "", o_budget: "",
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const tpl = templates.find((t) => t.id === f.template_id);
  const depts = departments.filter((d) => d.organization_id === f.organization_id);

  const validate = (): string | null => {
    if (step === 0 && f.name.trim().length < 2) return "Give the project a name.";
    if (step === 0 && f.target_date && f.start_date && f.target_date < f.start_date) return "Target date must be after the start date.";
    if (step === 0 && f.members.trim()) {
      const bad = f.members.split(/[\s,;]+/).filter(Boolean).filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
      if (bad.length) return `Invalid email: ${bad[0]}`;
    }
    if (step === 1 && f.p_description.trim().length < 10) return "Describe what is happening (at least a sentence).";
    return null;
  };
  const next = () => { const e = validate(); setError(e); if (!e) setStep((s) => Math.min(STEPS.length - 1, s + 1)); };

  async function runAssessment() {
    setBusy(true); setAiError(null);
    const res = await preliminaryAssessment({
      project: f.name, what_is_happening: f.p_description, where: f.p_location, since: f.p_started_on, who_is_affected: f.p_people_affected,
      frequency: f.p_frequency, impact: f.p_business_impact, already_tried: f.p_previous_attempts, desired_outcome: f.o_desired, target: f.o_target, constraints: f.o_constraints,
    });
    setBusy(false);
    if (res.ok) setAssessment(res.data as Assessment); else setAiError(res.error);
  }

  async function create() {
    setBusy(true); setError(null);
    const res = await createProject({
      name: f.name, organization_id: f.organization_id || null, department_id: f.department_id || null, template_id: f.template_id || null,
      category: f.category || tpl?.category || "General", priority: f.priority as "medium", description: f.description,
      start_date: f.start_date || null, target_date: f.target_date || null, budget: f.budget ? Number(f.budget) : null,
      member_emails: f.members.split(/[\s,;]+/).filter(Boolean),
      problem: { description: f.p_description, location: f.p_location, started_on: f.p_started_on, people_affected: f.p_people_affected, frequency: f.p_frequency, business_impact: f.p_business_impact, previous_attempts: f.p_previous_attempts },
      outcome: { desired_performance: f.o_desired, objectives: f.o_objectives, target: f.o_target, constraints: f.o_constraints, available_budget: f.o_budget },
      preliminary_assessment: assessment ?? undefined,
    });
    if (!res.ok) { setBusy(false); setError(res.error); return; }
    const { id, notFound } = res.data as { id: string; notFound: string[] };
    let failed = 0;
    for (const file of files) {
      const fd = new FormData(); fd.set("file", file); fd.set("projectId", id);
      const up = await fetch("/api/files/upload", { method: "POST", body: fd });
      if (!up.ok) failed++;
    }
    if (notFound?.length) toast("error", `Not added (no account in this workspace): ${notFound.join(", ")}`);
    if (failed) toast("error", `${failed} file(s) could not be uploaded. You can add them in Stage II.`);
    toast("success", "Project created");
    router.push(`/app/projects/${id}?stage=1&panel=ai`);
  }

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <ol className="flex gap-2 overflow-x-auto md:flex-col" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={cn("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-[13px]", i === step ? "bg-white font-medium text-ink shadow-[var(--shadow-card)]" : i < step ? "text-ink-2" : "text-ink-3")}>
            <span className={cn("grid size-6 place-items-center rounded-full text-[11px] font-semibold", i < step ? "bg-success text-white" : i === step ? "bg-primary text-white" : "bg-muted")}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
            <span className="hidden md:inline">{s}</span>
          </li>
        ))}
      </ol>
      <Card className="p-6">
        <h2 className="text-lg font-semibold">{STEPS[step]}</h2>
        <div className="mt-5 space-y-4">
          {step === 0 ? (<>
            <Field label="Project name" htmlFor="name"><Input id="name" value={f.name} onChange={set("name")} placeholder="e.g. Reduce late deliveries in the Dubai region" autoFocus /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Workspace" htmlFor="org"><Select id="org" value={f.organization_id} onChange={(e) => setF({ ...f, organization_id: e.target.value, department_id: "" })}><option value="">Personal (just me)</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
              <Field label="Department" htmlFor="dept"><Select id="dept" value={f.department_id} onChange={set("department_id")} disabled={!depts.length}><option value="">{depts.length ? "None" : "No departments"}</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
              <Field label="Template" htmlFor="tpl" hint={tpl?.description}><Select id="tpl" value={f.template_id} onChange={set("template_id")}><option value="">No template</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_system ? "" : " (custom)"}</option>)}</Select></Field>
              <Field label="Priority" htmlFor="prio"><Select id="prio" value={f.priority} onChange={set("priority")}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></Select></Field>
              <Field label="Category" htmlFor="cat"><Input id="cat" value={f.category} onChange={set("category")} placeholder={tpl?.category ?? "e.g. Operations"} /></Field>
              <Field label="Project owner"><Input value={ownerName} disabled /></Field>
              <Field label="Start date" htmlFor="sd"><Input id="sd" type="date" value={f.start_date} onChange={set("start_date")} /></Field>
              <Field label="Target completion" htmlFor="td"><Input id="td" type="date" value={f.target_date} onChange={set("target_date")} /></Field>
            </div>
            <Field label="Short description" htmlFor="desc"><Textarea id="desc" value={f.description} onChange={set("description")} rows={2} /></Field>
            <Field label="Team members (optional)" htmlFor="mem" hint="Email addresses of existing users, separated by commas. Organization projects only accept members of that organization."><Input id="mem" value={f.members} onChange={set("members")} placeholder="name@company.com, …" /></Field>
          </>) : null}

          {step === 1 ? (<>
            {tpl?.content.questions.length ? <div className="rounded-xl bg-primary-50 p-4 text-[13px] text-ink-2"><p className="mb-1 font-medium text-primary">Questions from the “{tpl.name}” template</p><ul className="list-disc pl-5">{tpl.content.questions.map((q) => <li key={q}>{q}</li>)}</ul></div> : null}
            <Field label="What is happening?" htmlFor="p1"><Textarea id="p1" value={f.p_description} onChange={set("p_description")} rows={4} placeholder="Describe the problem in your own words. Include numbers if you have them." /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Where is it happening?" htmlFor="p2"><Input id="p2" value={f.p_location} onChange={set("p_location")} /></Field>
              <Field label="When did it start?" htmlFor="p3"><Input id="p3" value={f.p_started_on} onChange={set("p_started_on")} placeholder="e.g. Since March 2026" /></Field>
              <Field label="Who is affected?" htmlFor="p4"><Input id="p4" value={f.p_people_affected} onChange={set("p_people_affected")} /></Field>
              <Field label="How frequently does it happen?" htmlFor="p5"><Input id="p5" value={f.p_frequency} onChange={set("p_frequency")} /></Field>
            </div>
            <Field label="What is the impact?" htmlFor="p6"><Textarea id="p6" value={f.p_business_impact} onChange={set("p_business_impact")} rows={2} /></Field>
            <Field label="What has already been tried?" htmlFor="p7"><Textarea id="p7" value={f.p_previous_attempts} onChange={set("p_previous_attempts")} rows={2} /></Field>
          </>) : null}

          {step === 2 ? (<>
            <Field label="What should improve?" htmlFor="o1"><Textarea id="o1" value={f.o_desired} onChange={set("o_desired")} rows={2} /></Field>
            <Field label="What is the expected result?" htmlFor="o2"><Textarea id="o2" value={f.o_objectives} onChange={set("o_objectives")} rows={2} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="What is the target?" htmlFor="o3" hint="Measurable if possible, e.g. on-time delivery ≥ 95%"><Input id="o3" value={f.o_target} onChange={set("o_target")} /></Field>
              <Field label="What budget is available?" htmlFor="o5"><Input id="o5" value={f.o_budget} onChange={set("o_budget")} placeholder="e.g. Up to AED 50,000" /></Field>
            </div>
            <Field label="What are the limitations?" htmlFor="o4"><Textarea id="o4" value={f.o_constraints} onChange={set("o_constraints")} rows={2} /></Field>
            <Field label="Numeric project budget (optional, for tracking)" htmlFor="bud"><Input id="bud" type="number" min={0} value={f.budget} onChange={set("budget")} /></Field>
          </>) : null}

          {step === 3 ? (<>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line bg-subtle px-6 py-10 text-center hover:border-primary">
              <FileUp className="size-6 text-ink-3" /><span className="mt-2 text-sm font-medium">Add supporting files</span><span className="text-xs text-ink-3">PDF, DOCX, XLSX, CSV, TXT, PNG, JPG · up to your plan&apos;s file limit</span>
              <input type="file" multiple className="sr-only" accept=".pdf,.docx,.xlsx,.csv,.txt,.png,.jpg,.jpeg" onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
            </label>
            {files.length ? <ul className="divide-y divide-line rounded-xl border border-line">{files.map((file, i) => (
              <li key={i} className="flex items-center justify-between px-4 py-2.5 text-sm"><span className="truncate">{file.name} <span className="text-ink-3">· {(file.size / 1024).toFixed(0)} KB</span></span><button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${file.name}`}><Trash2 className="size-4 text-ink-3" /></button></li>
            ))}</ul> : <p className="text-sm text-ink-3">Optional — you can add evidence later in Stage II.</p>}
          </>) : null}

          {step === 4 ? (<>
            <p className="text-sm text-ink-3">The AI reviews your description, suggests what to investigate and what is missing. It does not draw conclusions yet.</p>
            {!assessment ? <Button variant="soft" onClick={runAssessment} loading={busy}><Sparkles />Run preliminary assessment</Button> : null}
            {aiError ? <p className="flex gap-2 rounded-xl bg-warning-50 p-3 text-sm text-warning"><AlertCircle className="size-4 shrink-0" />{aiError} You can skip this step.</p> : null}
            {assessment ? (
              <div className="space-y-4 rounded-2xl border border-line bg-subtle p-5 text-sm">
                <div className="flex items-center gap-2"><Badge tone="purple">{assessment.problem_type}</Badge><Badge tone="gray">Confidence: {assessment.confidence}</Badge></div>
                <p className="text-ink-2">{assessment.summary}</p>
                {[["Areas to investigate", assessment.likely_areas_to_investigate], ["Questions to answer", assessment.clarifying_questions], ["Suggested KPIs", assessment.suggested_kpis], ["Missing information", assessment.missing_information]].map(([t, items]) => (items as string[]).length ? (
                  <div key={t as string}><p className="font-medium text-ink">{t as string}</p><ul className="mt-1 list-disc pl-5 text-ink-2">{(items as string[]).map((x) => <li key={x}>{x}</li>)}</ul></div>) : null)}
              </div>
            ) : null}
          </>) : null}

          {step === 5 ? (
            <div className="space-y-2 text-sm">
              <p><span className="text-ink-3">Project:</span> <b>{f.name}</b></p>
              <p><span className="text-ink-3">Workspace:</span> {orgs.find((o) => o.id === f.organization_id)?.name ?? "Personal"}</p>
              <p><span className="text-ink-3">Template:</span> {tpl?.name ?? "None"}</p>
              <p><span className="text-ink-3">Files to upload:</span> {files.length}</p>
              <p><span className="text-ink-3">AI assessment:</span> {assessment ? "Included" : "Skipped"}</p>
              <p className="pt-2 text-ink-3">After creating the project you&apos;ll start in Stage I with the AI assistant open.</p>
            </div>
          ) : null}
        </div>
        {error ? <p className="mt-4 rounded-xl bg-danger-50 px-3 py-2 text-sm text-danger" role="alert">{error}</p> : null}
        <div className="mt-6 flex justify-between border-t border-line pt-5">
          <Button variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0 || busy}><ArrowLeft />Back</Button>
          {step < STEPS.length - 1 ? <Button onClick={next} disabled={busy}>{step === 4 && !assessment ? "Skip" : "Continue"}<ArrowRight /></Button> : <Button onClick={create} loading={busy}><Check />Create project</Button>}
        </div>
      </Card>
    </div>
  );
}
