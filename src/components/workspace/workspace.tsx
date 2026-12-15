"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Circle, Clock, Sparkles, ListTodo, LayoutList, Settings2, AlertCircle, Lock } from "lucide-react";
import { MethodologyWheel, type StageState } from "@/components/methodology-wheel";
import { Badge, Progress } from "@/components/ui/primitives";
import { Tabs } from "@/components/ui/client";
import { STAGES, type StageNumber } from "@/lib/stages";
import { stageChecks } from "@/lib/stage-completion";
import { cn } from "@/lib/utils";
import { AiPanel } from "./ai-panel";
import { StageControls } from "./stage-controls";
import { Comments } from "./comments";
import { ProjectSettings } from "./project-settings";
import { Stage1 } from "./stage1";
import { Stage2 } from "./stage2";
import { Stage3 } from "./stage3";
import { Stage4 } from "./stage4";
import { Stage5 } from "./stage5";
import { Stage6 } from "./stage6";
import { Stage7 } from "./stage7";
import { Stage8 } from "./stage8";
import type { WorkspaceData, Access } from "./types";

const STAGE_COMPONENTS = { 1: Stage1, 2: Stage2, 3: Stage3, 4: Stage4, 5: Stage5, 6: Stage6, 7: Stage7, 8: Stage8 } as const;

export function Workspace({ data, access, userId, initialStage, initialPanel }: { data: WorkspaceData; access: Access; userId: string; initialStage: number; initialPanel: "work" | "ai" }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [stage, setStageState] = React.useState<StageNumber>(initialStage as StageNumber);
  const [mobilePanel, setMobilePanel] = React.useState<"stages" | "work" | "ai">(initialPanel);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const setStage = (n: number) => {
    setStageState(n as StageNumber);
    const params = new URLSearchParams(sp.toString()); params.set("stage", String(n)); params.delete("panel");
    router.replace(`?${params.toString()}`, { scroll: false });
    setMobilePanel("work");
  };
  const p = data.project;
  const states = Object.fromEntries(data.stages.map((s) => [s.stage, s.status as StageState]));
  const approvedCount = data.stages.filter((s) => s.status === "approved").length;
  const def = STAGES[stage - 1];
  const checks = stageChecks(stage, data);
  const StageComponent = STAGE_COMPONENTS[stage];
  const record = data.stages.find((s) => s.stage === stage);
  const locked = stage > p.current_stage && record?.status === "not_started";
  const readOnly = access === "view";

  const left = (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-white p-4">
        <MethodologyWheel size={220} compact states={states} current={p.current_stage} active={stage} onSelect={setStage} />
        <div className="mt-3"><div className="mb-1 flex justify-between text-xs text-ink-3"><span>Overall progress</span><span>{approvedCount}/8 stages</span></div><Progress value={(approvedCount / 8) * 100} tone={approvedCount === 8 ? "success" : "primary"} /></div>
      </div>
      <nav aria-label="Stages" className="space-y-1">
        {STAGES.map((st) => {
          const status = states[st.n] ?? "not_started";
          const Icon = status === "approved" ? CheckCircle2 : status === "awaiting_approval" ? Clock : status === "in_progress" ? Circle : Circle;
          return (
            <button key={st.n} onClick={() => setStage(st.n)} aria-current={stage === st.n ? "step" : undefined}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition", stage === st.n ? "bg-white shadow-[var(--shadow-card)]" : "hover:bg-white/70")}>
              <Icon className={cn("size-4 shrink-0", status === "approved" ? "text-success" : status === "awaiting_approval" ? "text-warning" : status === "in_progress" ? "text-primary" : "text-line")} />
              <span className="min-w-0 flex-1"><span className={cn("block truncate font-medium", stage === st.n ? "text-ink" : "text-ink-2")}>{st.roman}. {st.name}</span><span className="block truncate text-[11.5px] text-ink-3">{st.question}</span></span>
              {p.current_stage === st.n ? <span className="size-1.5 rounded-full bg-ink" title="Current stage" /> : null}
            </button>
          );
        })}
      </nav>
      <div className="rounded-2xl border border-line bg-white p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">To complete Stage {def.roman}</p>
        <ul className="mt-2 space-y-2">{checks.map((c) => (
          <li key={c.label} className="flex gap-2 text-[13px]">{c.met ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />}
            <span><span className={c.met ? "text-ink-3 line-through" : "text-ink"}>{c.label}</span>{!c.met ? <span className="block text-[11.5px] text-ink-3">{c.hint}</span> : null}</span></li>))}</ul>
      </div>
    </div>
  );

  const center = (
    <div className="min-w-0">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <nav className="mb-1 flex items-center gap-1 text-[12.5px] text-ink-3" aria-label="Breadcrumb"><Link href="/app/projects" className="hover:text-ink">Projects</Link><span>/</span><span className="truncate">{p.code}</span></nav>
          <h1 className="truncate text-xl font-semibold tracking-tight">{p.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone="blue">{p.status.replace("_", " ")}</Badge><Badge tone={p.priority === "critical" ? "red" : p.priority === "high" ? "amber" : "gray"}>{p.priority}</Badge>
            {p.organizations ? <Badge tone="purple">{p.organizations.name}{p.departments ? ` · ${p.departments.name}` : ""}</Badge> : <Badge>Personal</Badge>}
            {readOnly ? <Badge tone="gray"><Lock className="size-3" />View only</Badge> : null}
          </div>
        </div>
        <button onClick={() => setSettingsOpen(true)} className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-subtle"><Settings2 className="size-4" />Project & team</button>
      </div>
      <div className="mb-5 rounded-2xl bg-gradient-to-r from-primary-50 to-secondary-50 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Stage {def.roman} · {record?.status?.replace("_", " ") ?? "not started"}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">{def.name}</h2>
        <p className="mt-0.5 text-ink-2">{def.question} <span className="text-ink-3">— {def.purpose}</span></p>
        {locked ? <p className="mt-2 text-[13px] text-ink-3">This stage comes later in the cycle. You can prepare it now; it becomes current once earlier stages are approved.</p> : null}
      </div>
      <StageComponent data={data} access={access} userId={userId} />
      <StageControls data={data} stage={stage} access={access} userId={userId} checks={checks} />
      <Comments data={data} stage={stage} userId={userId} />
    </div>
  );

  return (
    <div className="px-3 py-4 sm:px-6">
      <div className="mb-4 lg:hidden">
        <Tabs value={mobilePanel} onChange={(v) => setMobilePanel(v as "work")} tabs={[{ id: "stages", label: <><LayoutList className="size-4" />Stages</> }, { id: "work", label: <><ListTodo className="size-4" />Workspace</> }, { id: "ai", label: <><Sparkles className="size-4" />AI assistant</> }]} className="w-full justify-between" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_400px]">
        <aside className={cn("lg:sticky lg:top-4 lg:block lg:self-start", mobilePanel === "stages" ? "block" : "hidden")}>{left}</aside>
        <section className={cn("lg:block", mobilePanel === "work" ? "block" : "hidden")}>{center}
          <div className="mt-6 hidden lg:block 2xl:hidden"><AiPanel data={data} stage={stage} access={access} /></div>
        </section>
        <aside className={cn("2xl:sticky 2xl:top-4 2xl:block 2xl:h-[calc(100vh-2rem)] 2xl:self-start", mobilePanel === "ai" ? "block lg:hidden" : "hidden")}>
          <AiPanel data={data} stage={stage} access={access} />
        </aside>
      </div>
      <ProjectSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} data={data} access={access} userId={userId} />
    </div>
  );
}
