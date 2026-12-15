"use client";
import * as React from "react";
import { STAGES } from "@/lib/stages";
import { cn } from "@/lib/utils";

// Round SVG coordinates so server and browser produce identical markup (avoids hydration mismatches).
const rnd = (n: number) => Math.round(n * 100) / 100;

export type StageState = "approved" | "in_progress" | "awaiting_approval" | "not_started";

const STATE_COLOR: Record<StageState, string> = {
  approved: "#0d9488", in_progress: "#2563eb", awaiting_approval: "#d97706", not_started: "#cbd5e1",
};

/** Interactive eight-stage circular diagram. Without `states` it is a marketing explainer; with them it shows project progress. */
export function MethodologyWheel({ size = 340, states, current, active, onSelect, compact }: {
  size?: number; states?: Partial<Record<number, StageState>>; current?: number; active?: number; onSelect?: (n: number) => void; compact?: boolean;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const sel = active ?? hover ?? current ?? 1;
  const r = size / 2, outer = r - 6, inner = r * 0.56;
  const seg = (i: number) => {
    const gap = 0.025;
    const a0 = (i / 8) * Math.PI * 2 - Math.PI / 2 + gap, a1 = ((i + 1) / 8) * Math.PI * 2 - Math.PI / 2 - gap;
    const p = (rad: number, a: number) => `${rnd(r + rad * Math.cos(a))},${rnd(r + rad * Math.sin(a))}`;
    return `M${p(outer, a0)} A${outer},${outer} 0 0 1 ${p(outer, a1)} L${p(inner, a1)} A${inner},${inner} 0 0 0 ${p(inner, a0)} Z`;
  };
  const labelPos = (i: number) => { const a = ((i + 0.5) / 8) * Math.PI * 2 - Math.PI / 2; const rad = (outer + inner) / 2; return { x: rnd(r + rad * Math.cos(a)), y: rnd(r + rad * Math.sin(a)) }; };
  const s = STAGES[sel - 1];
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="group" aria-label="Eight-stage problem-solving cycle">
        <defs>
          <linearGradient id="sfwheel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2563eb" /><stop offset="100%" stopColor="#7c3aed" /></linearGradient>
        </defs>
        {STAGES.map((st, i) => {
          const state = states?.[st.n];
          const fill = states ? STATE_COLOR[state ?? "not_started"] : "url(#sfwheel)";
          const isSel = sel === st.n;
          const pos = labelPos(i);
          return (
            <g key={st.n} className={cn(onSelect || !states ? "cursor-pointer" : "")}
              onMouseEnter={() => setHover(st.n)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(st.n)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(st.n); setHover(st.n); } }}
              tabIndex={0} role="button" aria-label={`Stage ${st.roman}: ${st.name}${state ? ` — ${state.replace("_", " ")}` : ""}`} aria-pressed={isSel}>
              <path d={seg(i)} fill={fill} opacity={states ? (isSel ? 1 : 0.85) : isSel ? 1 : 0.18 + (i % 2) * 0.06} stroke={isSel ? "#0f172a" : "none"} strokeWidth={isSel ? 1.5 : 0} style={{ transition: "opacity .2s" }} />
              <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize={compact ? 11 : 13} fontWeight={600} fill={states ? (state && state !== "not_started" ? "#fff" : "#475569") : isSel ? "#fff" : "#1e293b"} style={{ pointerEvents: "none" }}>{st.roman}</text>
              {current === st.n ? <circle cx={pos.x} cy={pos.y - (compact ? 13 : 16)} r={3} fill="#0f172a" /> : null}
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center" style={{ maxWidth: inner * 1.5 }}>
          <div className={cn("font-semibold uppercase tracking-wider text-secondary", compact ? "text-[9px]" : "text-[10.5px]")}>Stage {s.roman}</div>
          <div className={cn("font-semibold leading-tight text-ink", compact ? "text-[12.5px]" : "text-[15px]")}>{s.name}</div>
          {!compact ? <div className="mt-1 text-[12.5px] text-ink-3">{s.question}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function MethodologyExplorer() {
  const [active, setActive] = React.useState(1);
  const s = STAGES[active - 1];
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <MethodologyWheel active={active} onSelect={setActive} size={380} />
      <div>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((st) => (
            <button key={st.n} onClick={() => setActive(st.n)} className={cn("rounded-full px-3 py-1 text-[12.5px] font-medium transition", active === st.n ? "bg-ink text-white" : "bg-muted text-ink-2 hover:bg-line")}>{st.roman}</button>
          ))}
        </div>
        <div key={s.n} className="animate-in mt-6">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">Stage {s.roman}</p>
          <h3 className="mt-1 text-3xl font-semibold tracking-tight text-ink">{s.name}</h3>
          <p className="mt-2 text-xl text-ink-3">“{s.question}”</p>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-2">{s.purpose}</p>
          <div className="mt-5 rounded-2xl border border-line bg-subtle p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">Deliverable</p>
            <p className="mt-1 text-sm font-medium text-ink">{s.deliverable}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
