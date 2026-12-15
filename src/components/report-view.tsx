import type { ReportBlock, ReportContent } from "@/lib/reports/types";
import { AlertTriangle } from "lucide-react";

function Block({ b }: { b: ReportBlock }) {
  switch (b.type) {
    case "p": return <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{b.text}</p>;
    case "list": return <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-ink-2">{b.items.map((i, k) => <li key={k}>{i}</li>)}</ul>;
    case "kv": return <dl className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-[200px_1fr]">{b.rows.map(([k, v], i) => <div key={i} className="contents"><dt className="text-ink-3">{k}</dt><dd className="text-ink">{v}</dd></div>)}</dl>;
    case "table": return (
      <div className="overflow-x-auto"><table className="w-full min-w-[480px] border-collapse text-[12.5px]">
        <thead><tr>{b.head.map((h) => <th key={h} className="border-b border-line bg-subtle px-2 py-1.5 text-left font-semibold">{h}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line px-2 py-1.5 align-top">{c}</td>)}</tr>)}</tbody></table></div>);
    case "bars": return <div className="space-y-1.5">{b.items.map((i) => (
      <div key={i.label} className="grid grid-cols-[160px_1fr_70px] items-center gap-2 text-[12.5px]"><span className="truncate">{i.label}</span>
        <span className="h-2.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${i.max ? Math.min(100, (i.value / i.max) * 100) : 0}%` }} /></span>
        <span className="text-right tabular-nums">{i.value}{i.suffix ?? ""}</span></div>))}</div>;
    case "missing": return <p className="flex items-start gap-2 rounded-lg bg-warning-50 px-3 py-2 text-[12.5px] text-warning print:border print:border-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{b.text}</p>;
  }
}

/** Renders assembled report content. Used in-app, on share links and for printing. */
export function ReportView({ content }: { content: ReportContent }) {
  const m = content.meta;
  return (
    <article className="report mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-[var(--shadow-card)] print:max-w-none print:rounded-none print:p-0 print:shadow-none sm:p-12">
      <header className="mb-10 border-b border-line pb-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary customer logo URL */}
        {m.logo_url ? <img src={m.logo_url} alt="" className="mb-6 h-10 w-auto" /> : null}
        <p className="text-[12px] font-medium uppercase tracking-wider text-primary">{m.company_name ?? m.organization ?? ""}</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{m.title}</h1>
        <p className="mt-1 text-[13px] text-ink-2">{m.project_code} · {m.project_name}</p>
        <p className="mt-4 text-[12px] text-ink-3">Prepared by {m.author} · {m.report_date} · Version {m.version}{m.approval ? ` · ${m.approval}` : " · Not yet approved"}</p>
      </header>
      <nav className="mb-10 print:break-after-page"><p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-ink-3">Contents</p>
        <ol className="list-decimal space-y-0.5 pl-5 text-[13px] text-ink-2">{content.sections.filter((s) => !s.hidden).map((s) => <li key={s.id}><a href={`#${s.id}`} className="hover:text-primary">{s.title}</a></li>)}</ol></nav>
      <div className="space-y-9">{content.sections.filter((s) => !s.hidden).map((s, i) => (
        <section key={s.id} id={s.id} className="break-inside-avoid-page scroll-mt-20">
          <h2 className="mb-3 text-[17px] font-semibold">{i + 1}. {s.title}</h2>
          <div className="space-y-3">{s.edited_text ? <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-2">{s.edited_text}</p> : s.blocks.map((b, k) => <Block key={k} b={b} />)}</div>
        </section>))}</div>
    </article>
  );
}
