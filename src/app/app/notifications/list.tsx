"use client";
import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck, AtSign, ClipboardCheck, ListTodo, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/primitives";
import { Tabs, useAction } from "@/components/ui/client";
import { markNotificationsRead } from "@/server/actions/workspace";
import { relTime, cn } from "@/lib/utils";

type N = { id: string; kind: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string };
const ICON: Record<string, React.ComponentType<{ className?: string }>> = { mention: AtSign, approval_requested: ClipboardCheck, approval_approved: ClipboardCheck, approval_rejected: ClipboardCheck, task_assigned: ListTodo, member_added: UserPlus };

export function NotificationList({ items }: { items: N[] }) {
  const [tab, setTab] = React.useState("unread");
  const { exec, pending } = useAction();
  const unread = items.filter((n) => !n.read_at);
  const shown = tab === "unread" ? unread : items;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2"><Tabs value={tab} onChange={setTab} tabs={[{ id: "unread", label: "Unread", count: unread.length }, { id: "all", label: "All" }]} />
        {unread.length ? <Button size="sm" variant="ghost" loading={pending} onClick={() => exec(() => markNotificationsRead("all"), { success: "All marked as read" })}><CheckCheck />Mark all read</Button> : null}</div>
      {shown.length ? <Card className="divide-y divide-line">{shown.map((n) => {
        const Icon = ICON[n.kind] ?? Bell;
        const body = <><Icon className={cn("mt-0.5 size-4 shrink-0", n.read_at ? "text-ink-3" : "text-primary")} />
          <span className="min-w-0 flex-1"><span className={cn("block text-[13.5px]", !n.read_at && "font-semibold")}>{n.title}</span>{n.body ? <span className="block text-[12.5px] text-ink-2">{n.body}</span> : null}</span>
          <span className="shrink-0 text-[11.5px] text-ink-3">{relTime(n.created_at)}</span></>;
        const mark = () => { if (!n.read_at) exec(() => markNotificationsRead([n.id]), { refresh: false }); };
        return n.link ? <Link key={n.id} href={n.link} onClick={mark} className="flex items-start gap-3 px-4 py-3 hover:bg-subtle">{body}</Link>
          : <button key={n.id} onClick={mark} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-subtle">{body}</button>;
      })}</Card> : <EmptyState icon={<Bell />} title={tab === "unread" ? "You're all caught up" : "No notifications yet"} />}
    </div>
  );
}
