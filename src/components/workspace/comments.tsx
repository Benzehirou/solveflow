"use client";
import * as React from "react";
import { MessageSquare, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Card, CardHeader, Textarea } from "@/components/ui/primitives";
import { useAction } from "@/components/ui/client";
import { addComment, deleteComment } from "@/server/actions/projects";
import { relTime } from "@/lib/utils";
import type { WorkspaceData } from "./types";

export function Comments({ data, stage, userId }: { data: WorkspaceData; stage: number; userId: string }) {
  const { exec, pending } = useAction();
  const [body, setBody] = React.useState("");
  const list = data.comments.filter((c) => c.stage === stage);
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? "Former member";
  const mentionable = data.people.filter((p) => p.id !== userId);
  const submit = () => {
    const mentions = mentionable.filter((p) => body.includes(`@${p.name}`)).map((p) => p.id);
    exec(() => addComment(data.project.id, stage, body, mentions), { onSuccess: () => setBody("") });
  };
  return (
    <Card className="mt-6">
      <CardHeader title={<span className="flex items-center gap-2"><MessageSquare className="size-4 text-ink-3" />Discussion</span>} description="Comments on this stage. Type @ and a name to mention a teammate." />
      <div className="space-y-4 p-5">
        {list.map((c) => (
          <div key={c.id} className="flex gap-3">
            <Avatar name={name(c.author_id)} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px]"><b className="font-medium">{name(c.author_id)}</b> <span className="text-ink-3">· {relTime(c.created_at)}</span></p>
              <p className="whitespace-pre-wrap text-sm text-ink-2">{c.body}</p>
            </div>
            {c.author_id === userId ? <button onClick={() => exec(() => deleteComment(c.id, data.project.id))} aria-label="Delete comment" className="self-start rounded p-1 text-ink-3 hover:bg-muted"><Trash2 className="size-3.5" /></button> : null}
          </div>
        ))}
        <div>
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment…" className="min-h-[64px]" maxLength={5000} aria-label="Add a comment" />
          {mentionable.length ? <div className="mt-1.5 flex flex-wrap gap-1">{mentionable.slice(0, 8).map((p) => <button key={p.id} onClick={() => setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `)} className="rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-ink-2 hover:bg-line">@{p.name}</button>)}</div> : null}
          <div className="mt-2 flex justify-end"><Button size="sm" onClick={submit} loading={pending} disabled={!body.trim()}>Comment</Button></div>
        </div>
      </div>
    </Card>
  );
}
