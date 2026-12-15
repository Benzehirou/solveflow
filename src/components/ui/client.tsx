"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { X, CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------------- Toasts ---------------- */
type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = React.createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => React.useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const push = React.useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="animate-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-white px-4 py-3 text-sm shadow-[var(--shadow-pop)]">
            {t.kind === "success" ? <CheckCircle2 className="mt-0.5 size-4 text-success" /> : <AlertCircle className="mt-0.5 size-4 text-danger" />}
            <span className="flex-1 text-ink-2">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Server action hook ---------------- */
type Result<T> = { ok: true; data?: T } | { ok: false; error: string };
export function useAction() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const exec = React.useCallback(<T,>(fn: () => Promise<Result<T>>, opts: { success?: string; refresh?: boolean; onSuccess?: (d: T | undefined) => void } = {}) =>
    new Promise<Result<T>>((resolve) => {
      start(async () => {
        const res = await fn().catch(() => ({ ok: false as const, error: "Network error. Please try again." }));
        if (res.ok) {
          if (opts.success) toast("success", opts.success);
          opts.onSuccess?.(res.data);
          if (opts.refresh !== false) router.refresh();
        } else toast("error", res.error);
        resolve(res);
      });
    }), [toast, router]);
  return { exec, pending };
}

/* ---------------- Dialog ---------------- */
export function Dialog({ open, onClose, title, description, children, wide }: { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; wide?: boolean }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("m-auto w-[calc(100vw-2rem)] rounded-2xl border border-line bg-white p-0 shadow-[var(--shadow-pop)] backdrop:bg-ink/30 backdrop:backdrop-blur-[2px]", wide ? "max-w-3xl" : "max-w-lg")}>
      {open ? (
        <div className="max-h-[85vh] overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white px-5 py-4">
            <div><h2 className="text-base font-semibold text-ink">{title}</h2>{description ? <p className="mt-0.5 text-[13px] text-ink-3">{description}</p> : null}</div>
            <button onClick={onClose} className="rounded-full p-1.5 text-ink-3 hover:bg-muted" aria-label="Close"><X className="size-4" /></button>
          </div>
          <div className="p-5">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs({ tabs, value, onChange, className }: { tabs: { id: string; label: React.ReactNode; count?: number }[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1", className)}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition", value === t.id ? "bg-white text-ink shadow-sm" : "text-ink-3 hover:text-ink")}>
          {t.label}{typeof t.count === "number" ? <span className="rounded-full bg-muted px-1.5 text-[11px] text-ink-3">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Auto-save hook ---------------- */
export function useAutosave<T>(value: T, save: (v: T) => Promise<{ ok: boolean; error?: string }>, delay = 900) {
  const [state, setState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const first = React.useRef(true);
  const latest = React.useRef(value);
  React.useEffect(() => { latest.current = value; });
  const serialized = JSON.stringify(value);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    setState("saving");
    const t = setTimeout(async () => {
      const r = await save(latest.current).catch(() => ({ ok: false }));
      setState(r.ok ? "saved" : "error");
    }, delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized]);
  return state;
}

export function SaveIndicator({ state }: { state: "idle" | "saving" | "saved" | "error" }) {
  if (state === "idle") return null;
  return <span className={cn("text-xs", state === "error" ? "text-danger" : "text-ink-3")} aria-live="polite">{state === "saving" ? "Saving…" : state === "saved" ? "All changes saved" : "Not saved — check your connection"}</span>;
}

/* ---------------- Minimal safe markdown ---------------- */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={k + i}>{part.slice(2, -2)}</strong> :
    part.startsWith("_") && part.endsWith("_") && part.length > 2 ? <em key={k + i}>{part.slice(1, -1)}</em> :
    part.startsWith("`") && part.endsWith("`") ? <code key={k + i} className="rounded bg-muted px-1 text-[0.9em]">{part.slice(1, -1)}</code> : part);
  return (
    <div className={cn("prose-sf text-sm leading-relaxed text-ink-2", className)}>
      {blocks.map((b, bi) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          const ordered = /^\s*\d+\./.test(lines[0]);
          const items = lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), `${bi}-${i}-`)}</li>);
          return ordered ? <ol key={bi}>{items}</ol> : <ul key={bi}>{items}</ul>;
        }
        if (/^#{1,4}\s/.test(lines[0])) return <h4 key={bi}>{inline(lines[0].replace(/^#+\s/, ""), `${bi}h`)}{lines.slice(1).length ? <span className="block font-normal">{inline(lines.slice(1).join(" "), `${bi}hb`)}</span> : null}</h4>;
        return <p key={bi}>{lines.map((l, i) => <React.Fragment key={i}>{i ? <br /> : null}{inline(l, `${bi}-${i}-`)}</React.Fragment>)}</p>;
      })}
    </div>
  );
}
