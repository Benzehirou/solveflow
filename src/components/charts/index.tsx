"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, ReferenceLine, Legend, Scatter, ScatterChart, ZAxis } from "recharts";

const AX = { fontSize: 11, fill: "#64748b" };
const GRID = "#eef0f3";
export const PALETTE = ["#2563eb", "#7c3aed", "#0d9488", "#d97706", "#e5484d", "#0891b2", "#9333ea", "#65a30d"];
const tooltipStyle = { borderRadius: 12, border: "1px solid #e6e8ec", fontSize: 12, boxShadow: "0 8px 24px -12px rgba(15,23,42,.2)" };

/** Pareto: bars sorted descending + cumulative % line, 80% reference. */
export function ParetoChart({ items }: { items: { label: string; count: number }[] }) {
  const sorted = [...items].filter((i) => i.count > 0).sort((a, b) => b.count - a.count);
  const total = sorted.reduce((a, b) => a + b.count, 0) || 1;
  const data = sorted.map((i, k) => { const cum = sorted.slice(0, k + 1).reduce((a, b) => a + b.count, 0); return { ...i, cumulative: Math.round((cum / total) * 1000) / 10 }; });
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 30 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AX} interval={0} angle={-20} textAnchor="end" height={50} />
        <YAxis yAxisId="l" tick={AX} allowDecimals={false} />
        <YAxis yAxisId="r" orientation="right" tick={AX} domain={[0, 100]} unit="%" />
        <Tooltip contentStyle={tooltipStyle} />
        <ReferenceLine yAxisId="r" y={80} stroke="#d97706" strokeDasharray="4 4" />
        <Bar yAxisId="l" dataKey="count" name="Occurrences" fill="#2563eb" radius={[6, 6, 0, 0]} />
        <Line yAxisId="r" dataKey="cumulative" name="Cumulative %" stroke="#7c3aed" strokeWidth={2} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function RankingChart({ items }: { items: { title: string; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, items.length * 44)}>
      <BarChart data={items} layout="vertical" margin={{ top: 0, right: 30, left: 10, bottom: 0 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" domain={[0, 5]} tick={AX} />
        <YAxis type="category" dataKey="title" tick={AX} width={150} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} / 5`, "Weighted score"]} />
        <Bar dataKey="total" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 11, fill: "#334155" }}>
          {items.map((_, i) => <Cell key={i} fill={i === 0 ? "#2563eb" : "#bfd0fb"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function KpiTrendChart({ points, target, baseline, unit }: { points: { date: string; value: number; phase: string }[]; target?: number | null; baseline?: number | null; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={points} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tick={AX} />
        <YAxis tick={AX} unit={unit && unit.length <= 3 ? unit : undefined} />
        <Tooltip contentStyle={tooltipStyle} />
        {typeof target === "number" ? <ReferenceLine y={target} stroke="#0d9488" strokeDasharray="4 4" label={{ value: "Target", fontSize: 10, fill: "#0d9488", position: "insideTopRight" }} /> : null}
        {typeof baseline === "number" ? <ReferenceLine y={baseline} stroke="#94a3b8" strokeDasharray="2 4" label={{ value: "Baseline", fontSize: 10, fill: "#64748b", position: "insideBottomRight" }} /> : null}
        <Line dataKey="value" stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BeforeAfterChart({ items }: { items: { name: string; before: number | null; after: number | null; target: number | null }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(200, items.length * 60)}>
      <BarChart data={items} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={AX} />
        <YAxis tick={AX} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="before" name="Before" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
        <Bar dataKey="after" name="After" fill="#2563eb" radius={[6, 6, 0, 0]} />
        <Bar dataKey="target" name="Target" fill="#0d9488" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BudgetChart({ items }: { items: { name: string; budget: number; actual: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={items} margin={{ top: 10, right: 10, left: 0, bottom: 30 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" tick={AX} interval={0} angle={-15} textAnchor="end" height={50} />
        <YAxis tick={AX} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="budget" name="Budget" fill="#bfd0fb" radius={[6, 6, 0, 0]} />
        <Bar dataKey="actual" name="Actual" fill="#7c3aed" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SimpleBars({ data, dataKey = "value", nameKey = "name", height = 220, color = "#2563eb" }: { data: Record<string, string | number>[]; dataKey?: string; nameKey?: string; height?: number; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={nameKey} tick={AX} />
        <YAxis tick={AX} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey={dataKey} fill={color} radius={[6, 6, 0, 0]}>{data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendLines({ data, keys, height = 240 }: { data: Record<string, string | number>[]; keys: string[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="period" tick={AX} />
        <YAxis tick={AX} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {keys.map((k, i) => <Line key={k} dataKey={k} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Risk matrix: likelihood × impact scatter on a 5×5 grid. */
export function RiskMatrix({ risks }: { risks: { title: string; likelihood: number; impact: number }[] }) {
  const cellColor = (l: number, i: number) => { const s = l * i; return s >= 15 ? "#fde2e3" : s >= 8 ? "#fff1d6" : "#e3f6f2"; };
  return (
    <div className="grid grid-cols-[24px_1fr] gap-1">
      <div className="flex items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[11px] text-ink-3">Likelihood →</span></div>
      <div>
        <div className="grid grid-cols-5 gap-1">
          {[5, 4, 3, 2, 1].flatMap((l) => [1, 2, 3, 4, 5].map((i) => {
            const here = risks.filter((r) => r.likelihood === l && r.impact === i);
            return <div key={`${l}-${i}`} className="flex min-h-12 flex-wrap content-start gap-1 rounded-lg p-1" style={{ background: cellColor(l, i) }} title={`Likelihood ${l} × Impact ${i}`}>
              {here.map((r, k) => <span key={k} className="max-w-full truncate rounded-md bg-white/80 px-1.5 py-0.5 text-[10.5px] text-ink-2 shadow-sm" title={r.title}>{r.title}</span>)}
            </div>;
          }))}
        </div>
        <p className="mt-1 text-center text-[11px] text-ink-3">Impact →</p>
      </div>
    </div>
  );
}

export function CostBenefitScatter({ items }: { items: { title: string; cost: number; benefit: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ScatterChart margin={{ top: 10, right: 20, left: -10, bottom: 10 }}>
        <CartesianGrid stroke={GRID} />
        <XAxis type="number" dataKey="cost" name="Cost score (5 = cheapest)" domain={[0, 5]} tick={AX} label={{ value: "Affordability (5 = cheapest)", fontSize: 11, fill: "#64748b", position: "insideBottom", offset: -5 }} />
        <YAxis type="number" dataKey="benefit" name="Effectiveness" domain={[0, 5]} tick={AX} />
        <ZAxis range={[120, 120]} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: "3 3" }} formatter={(v, n) => [v, n]} labelFormatter={() => ""} />
        <Scatter data={items} fill="#7c3aed">{items.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Scatter>
      </ScatterChart>
    </ResponsiveContainer>
  );
}
