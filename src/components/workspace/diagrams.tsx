"use client";
// Visual renderers for analysis artefacts (pure SVG/HTML, no external diagram runtime).

export function FishboneDiagram({ effect, categories }: { effect: string; categories: { name: string; causes: string[] }[] }) {
  const W = 900, H = 420, spineY = H / 2, headW = 170;
  const n = Math.max(categories.length, 1);
  const perSide = Math.ceil(n / 2);
  const spineStart = 30, spineEnd = W - headW - 20;
  const step = (spineEnd - spineStart) / (perSide + 0.5);
  const wrap = (t: string, max = 22) => { const words = t.split(" "); const lines: string[] = []; let cur = ""; for (const w of words) { if ((cur + " " + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } if (cur) lines.push(cur); return lines.slice(0, 3); };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Fishbone diagram for ${effect}`}>
      <line x1={spineStart} y1={spineY} x2={spineEnd} y2={spineY} stroke="#0f172a" strokeWidth={3} />
      <polygon points={`${spineEnd},${spineY - 8} ${spineEnd + 14},${spineY} ${spineEnd},${spineY + 8}`} fill="#0f172a" />
      <rect x={spineEnd + 16} y={spineY - 46} width={headW - 6} height={92} rx={14} fill="#eff4ff" stroke="#2563eb" />
      {wrap(effect || "Effect / problem", 20).map((l, i, arr) => <text key={i} x={spineEnd + 16 + (headW - 6) / 2} y={spineY - (arr.length - 1) * 8 + i * 16 + 4} textAnchor="middle" fontSize={13} fontWeight={600} fill="#1d4ed8">{l}</text>)}
      {categories.map((c, i) => {
        const top = i % 2 === 0;
        const col = Math.floor(i / 2);
        const x = spineStart + step * (col + 1);
        const y2 = top ? 40 : H - 40;
        const x1 = x - 70;
        return (
          <g key={i}>
            <line x1={x1} y1={y2} x2={x} y2={spineY} stroke="#7c3aed" strokeWidth={2} />
            <rect x={x1 - 60} y={top ? y2 - 26 : y2 + 4} width={120} height={22} rx={11} fill="#f5f0ff" />
            <text x={x1} y={top ? y2 - 11 : y2 + 19} textAnchor="middle" fontSize={12} fontWeight={600} fill="#6d28d9">{c.name}</text>
            {c.causes.slice(0, 5).map((cause, j) => {
              const t = (j + 1) / (Math.min(c.causes.length, 5) + 1);
              const cx = x1 + (x - x1) * t, cy = y2 + (spineY - y2) * t;
              return <g key={j}><line x1={cx} y1={cy} x2={cx + 54} y2={cy} stroke="#cbd5e1" /><text x={cx + 58} y={cy + 4} fontSize={10.5} fill="#334155">{cause.length > 26 ? cause.slice(0, 25) + "…" : cause}</text></g>;
            })}
          </g>
        );
      })}
    </svg>
  );
}

export function FiveWhysChain({ problem, whys, root }: { problem: string; whys: string[]; root?: string }) {
  return (
    <ol className="space-y-2">
      <li className="rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white">Problem: {problem || "—"}</li>
      {whys.map((w, i) => (
        <li key={i} className="relative ml-4 border-l-2 border-primary/30 pl-5">
          <span className="absolute -left-[9px] top-3 size-4 rounded-full border-2 border-white bg-primary" />
          <div className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm"><span className="mr-2 text-[11px] font-semibold uppercase text-primary">Why {i + 1}</span>{w || <span className="text-ink-3">…</span>}</div>
        </li>
      ))}
      {root ? <li className="ml-4 rounded-xl border border-warning/40 bg-warning-50 px-4 py-3 text-sm"><span className="mr-2 text-[11px] font-semibold uppercase text-warning">Candidate root cause</span>{root}</li> : null}
    </ol>
  );
}

export type ProcessStep = { id: string; name: string; type: "start" | "task" | "decision" | "end"; owner: string; duration: string; issue: boolean };
export function ProcessFlow({ steps }: { steps: ProcessStep[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.id} className="flex items-center gap-2">
          <div className={
            s.type === "decision" ? "grid size-24 rotate-45 place-items-center rounded-lg border-2 border-secondary bg-secondary-50" :
            s.type === "start" || s.type === "end" ? "rounded-full border-2 border-ink bg-white px-4 py-2" :
            `rounded-xl border-2 px-3 py-2 ${s.issue ? "border-danger bg-danger-50" : "border-primary bg-primary-50"}`}>
            <div className={s.type === "decision" ? "-rotate-45 px-1 text-center text-[11px] font-medium leading-tight" : "text-center"}>
              <p className="text-[12.5px] font-medium">{s.name || "Step"}</p>
              {s.type !== "decision" && (s.owner || s.duration) ? <p className="text-[10.5px] text-ink-3">{[s.owner, s.duration].filter(Boolean).join(" · ")}</p> : null}
              {s.issue && s.type !== "decision" ? <p className="text-[10px] font-semibold text-danger">Problem area</p> : null}
            </div>
          </div>
          {i < steps.length - 1 ? <span className="text-ink-3" aria-hidden>→</span> : null}
        </div>
      ))}
    </div>
  );
}
