"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/client";
import { cn } from "@/lib/utils";

export type FieldSpec =
  | { name: string; label: string; type: "text" | "textarea" | "date" | "number"; hint?: string; required?: boolean; wide?: boolean; placeholder?: string }
  | { name: string; label: string; type: "select"; options: { value: string; label: string }[]; hint?: string; wide?: boolean }
  | { name: string; label: string; type: "checkbox"; hint?: string; wide?: boolean }
  | { name: string; label: string; type: "multi"; options: { value: string; label: string }[]; hint?: string; wide?: boolean };

export function FormDialog({ open, onClose, title, description, fields, initial, onSubmit, submitLabel = "Save", pending }: {
  open: boolean; onClose: () => void; title: string; description?: string; fields: FieldSpec[]; initial: Record<string, unknown>;
  onSubmit: (values: Record<string, unknown>) => void; submitLabel?: string; pending?: boolean;
}) {
  const [v, setV] = React.useState<Record<string, unknown>>(initial);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setV(initial); }
  const set = (k: string, val: unknown) => setV((s) => ({ ...s, [k]: val }));
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} wide={fields.length > 6}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(v); }} className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.name} className={cn(f.wide || f.type === "textarea" || f.type === "multi" ? "sm:col-span-2" : "")}>
            {f.type === "checkbox" ? (
              <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={Boolean(v[f.name])} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>
            ) : (
              <Field label={f.label} hint={f.hint} htmlFor={`fd-${f.name}`}>
                {f.type === "textarea" ? <Textarea id={`fd-${f.name}`} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} rows={3} placeholder={f.placeholder} /> :
                  f.type === "select" ? <Select id={`fd-${f.name}`} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select> :
                  f.type === "multi" ? (
                    <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-line p-2">
                      {f.options.length ? f.options.map((o) => {
                        const arr = (v[f.name] as string[]) ?? [];
                        const on = arr.includes(o.value);
                        return <button type="button" key={o.value} onClick={() => set(f.name, on ? arr.filter((x) => x !== o.value) : [...arr, o.value])} className={cn("rounded-full px-2.5 py-1 text-[12px]", on ? "bg-primary text-white" : "bg-muted text-ink-2")}>{o.label}</button>;
                      }) : <span className="text-xs text-ink-3">Nothing to link yet.</span>}
                    </div>
                  ) :
                  <Input id={`fd-${f.name}`} type={f.type} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} required={f.required} placeholder={f.placeholder} step={f.type === "number" ? "any" : undefined} />}
              </Field>
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 border-t border-line pt-4 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={pending}>{submitLabel}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Hook for "add / edit item" flows. */
export function useEditor<T extends Record<string, unknown>>() {
  const [state, setState] = React.useState<{ open: boolean; id: string | null; initial: T | null }>({ open: false, id: null, initial: null });
  return {
    ...state,
    openNew: (initial: T) => setState({ open: true, id: null, initial }),
    openEdit: (id: string, initial: T) => setState({ open: true, id, initial }),
    close: () => setState((s) => ({ ...s, open: false })),
  };
}
