"use client";
import * as React from "react";
import { CheckCircle2, ArrowRight, Send, ShieldCheck, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Textarea, Badge } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { requestStageApproval, decideStageApproval, advanceStage, reopenStage } from "@/server/actions/projects";
import { STAGES } from "@/lib/stages";
import type { Check } from "@/lib/stage-completion";
import type { WorkspaceData, Access } from "./types";
import { relTime } from "@/lib/utils";

export function StageControls({ data, stage, access, checks }: { data: WorkspaceData; stage: number; access: Access; userId: string; checks: Check[] }) {
  const { exec, pending } = useAction();
  const [note, setNote] = React.useState("");
  const rec = data.stages.find((s) => s.stage === stage);
  const status = rec?.status ?? "not_started";
  const pendingApproval = data.approvals.find((a) => a.stage === stage && a.status === "pending");
  const lastDecided = data.approvals.find((a) => a.stage === stage && a.status !== "pending");
  const ready = checks.every((c) => c.met);
  const isCurrent = data.project.current_stage === stage;
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? "A team member";
  const def = STAGES[stage - 1];
  const selfComplete = access === "manage" && !data.requireApproval;

  if (access === "view") return null;
  return (
    <Card className="mt-6 p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold">Stage deliverable: {def.deliverable}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {status === "approved" ? `Approved${rec?.completed_at ? ` ${relTime(rec.completed_at)}` : ""}.` :
              status === "awaiting_approval" ? `Waiting for approval — requested by ${pendingApproval ? name(pendingApproval.requested_by) : "a team member"}.` :
              ready ? (selfComplete ? "All completion conditions are met. Mark the stage complete when you're satisfied." : "All completion conditions are met. Request approval when ready.") :
              `${checks.filter((c) => !c.met).length} completion condition(s) still open.`}
          </p>
          {lastDecided?.status === "rejected" && status !== "approved" ? <p className="mt-1 text-[13px] text-danger">Returned for changes by {name(lastDecided.decided_by)}{lastDecided.note ? `: “${lastDecided.note}”` : ""}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {status === "approved" ? <>
            <Badge tone="green" className="h-8 px-3"><CheckCircle2 className="size-3.5" />Approved</Badge>
            {access === "manage" && isCurrent ? <Button onClick={() => exec(() => advanceStage(data.project.id), { success: stage === 8 ? "Project marked complete" : "Moved to the next stage" })} loading={pending}>{stage === 8 ? "Complete project" : `Continue to Stage ${STAGES[stage].roman}`}<ArrowRight /></Button> : null}
            {access === "manage" ? <Button variant="ghost" onClick={() => exec(() => reopenStage(data.project.id, stage), { success: "Stage reopened" })} disabled={pending}><RotateCcw />Reopen</Button> : null}
          </> : status === "awaiting_approval" && pendingApproval ? (
            access === "manage" ? <>
              <Button onClick={() => exec(() => decideStageApproval(pendingApproval.id, "approved", note), { success: "Stage approved" })} loading={pending}><ShieldCheck />Approve stage</Button>
              <Button variant="secondary" onClick={() => exec(() => decideStageApproval(pendingApproval.id, "rejected", note), { success: "Returned for changes" })} disabled={pending || !note.trim()} title="Add a note explaining what to change"><XCircle />Return</Button>
            </> : <Badge tone="amber" className="h-8 px-3">Awaiting approval</Badge>
          ) : (
            <Button onClick={() => exec(() => requestStageApproval(data.project.id, stage, note), { success: selfComplete ? "Stage completed" : "Approval requested" })} loading={pending} disabled={!ready} title={ready ? undefined : "Complete the open conditions first"}>
              {selfComplete ? <><CheckCircle2 />Mark stage complete</> : <><Send />Request approval</>}
            </Button>
          )}
        </div>
      </div>
      {(status !== "approved" && (ready || pendingApproval)) ? <Textarea className="mt-4 min-h-[60px]" placeholder={pendingApproval && access === "manage" ? "Approval note (required when returning for changes)" : "Optional note for the approver"} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} /> : null}
    </Card>
  );
}
