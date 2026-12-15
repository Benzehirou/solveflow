"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/primitives";
import { Dialog, useAction } from "@/components/ui/client";
import { createDecision } from "@/server/actions/decisions";

export function NewDecision({ orgs }: { orgs: { id: string; name: string }[] }) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [org, setOrg] = React.useState(orgs[0]?.id ?? "");
  const { exec, pending } = useAction();
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus />New decision</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New standalone decision" description="For choices that are not part of a problem-solving project.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); exec(() => createDecision(title, org || null), { onSuccess: (d) => d && router.push(`/app/decisions/${d.id}`) }); }}>
          <Field label="What are you deciding?" htmlFor="dt"><Input id="dt" required minLength={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Choose a new warehouse management system" /></Field>
          {orgs.length ? <Field label="Share with organization" htmlFor="do"><Select id="do" value={org} onChange={(e) => setOrg(e.target.value)}><option value="">Private (only me)</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field> : null}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={pending}>Create</Button></div>
        </form>
      </Dialog>
    </>
  );
}
