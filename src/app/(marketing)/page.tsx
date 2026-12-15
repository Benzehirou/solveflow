import Link from "next/link";
import { ArrowRight, Check, CircleHelp, FileText, Sparkles, AlertTriangle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Section } from "@/components/marketing/chrome";
import { MethodologyExplorer, MethodologyWheel } from "@/components/methodology-wheel";
import { AI_CAPABILITIES, INDUSTRIES, FAQ } from "@/components/marketing/content";
import { PricingTable } from "@/components/marketing/pricing";
import { cn } from "@/lib/utils";

/** Plans are edited in the admin panel; refresh the public price list every 5 minutes. */
export const revalidate = 300;

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_20%,#eef2ff_0%,transparent_70%),radial-gradient(40%_40%_at_10%_80%,#f5f0ff_0%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 md:py-28 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-[12.5px] font-medium text-ink-2 shadow-sm">
              <Sparkles className="size-3.5 text-secondary" /> AI problem-solving consultant & decision-support system
            </span>
            <h1 className="mt-6 text-[44px] font-semibold leading-[1.04] tracking-tight text-ink md:text-6xl">
              Turn Business Problems Into <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">Proven Solutions.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-3">
              Describe a problem in plain language. SolveFlow guides you through a structured, evidence-based investigation — from root cause to approved decision, implementation plan and measured results.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={buttonVariants({ size: "lg" })}>Start Solving <ArrowRight /></Link>
              <Link href="/how-it-works" className={buttonVariants({ size: "lg", variant: "secondary" })}>Explore How It Works</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-ink-3">
              {["Free plan available", "Human approval on every key decision", "PDF & Word reports"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="size-4 text-success" />{t}</li>)}
            </ul>
          </div>
          <div className="relative">
            <div className="rounded-[28px] border border-line bg-white/80 p-6 shadow-[var(--shadow-pop)] backdrop-blur">
              <MethodologyWheel size={360} states={{ 1: "approved", 2: "approved", 3: "approved", 4: "in_progress" }} current={4} />
              <p className="mt-2 text-center text-xs text-ink-3">Illustration: a project progressing through the eight stages</p>
            </div>
          </div>
        </div>
      </section>

      {/* Methodology */}
      <Section id="methodology" eyebrow="The method" title="Eight stages. One continuous cycle." description="A proven continuous-improvement methodology turned into software. Click a stage to see what happens.">
        <MethodologyExplorer />
      </Section>

      {/* AI */}
      <div className="bg-subtle">
        <Section eyebrow="AI capabilities" title="A consultant that remembers, questions and explains." description="Not a chatbot. A structured AI engine with specialised workflows for every stage — and strict rules about evidence.">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {AI_CAPABILITIES.map((c) => (
              <div key={c.title} className="rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-card)]">
                <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary-50 to-secondary-50 text-primary"><c.icon className="size-5" /></div>
                <h3 className="mt-4 font-semibold text-ink">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-3">{c.body}</p>
              </div>
            ))}
          </div>
        </Section>
      </div>

      {/* Journey */}
      <Section eyebrow="Example journey" title="From “something is wrong” to measurable improvement." description="An illustrative walkthrough of how a delivery-delay investigation moves through SolveFlow.">
        <ol className="relative mx-auto max-w-3xl space-y-4">
          {[
            ["Identify", "A logistics manager writes: “Customers complain that orders arrive late.” The AI asks how late, since when, which routes and how it is measured — and helps write a measurable problem statement."],
            ["Gather", "The team uploads a dispatch log (CSV) and carrier reports. The AI summarises them, notes that one carrier report has no date, and suggests timing observations at the warehouse."],
            ["Analyse", "A Pareto chart from the real data shows where delays concentrate. Five Whys and a fishbone produce candidate causes — each marked as a hypothesis until validated."],
            ["Generate & select", "Four alternative solutions are compared in a weighted matrix. The AI explains trade-offs; the operations director approves the choice and records why."],
            ["Plan, test, improve", "The plan becomes tasks on a Kanban and Gantt. After rollout, KPI measurements are compared with the baseline — and the report states exactly what changed and what is still unknown."],
          ].map(([t, b], i) => (
            <li key={t} className="flex gap-4 rounded-2xl border border-line bg-white p-5 shadow-[var(--shadow-card)]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white">{i + 1}</span>
              <div><p className="font-semibold text-ink">{t}</p><p className="mt-1 text-sm leading-relaxed text-ink-3">{b}</p></div>
            </li>
          ))}
        </ol>
      </Section>

      {/* Report */}
      <div className="bg-subtle">
        <Section eyebrow="Reports" title="Reports your board will actually read." description="Generated from the data saved across all eight stages. Missing results are flagged — never filled in.">
          <div className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-7 shadow-[var(--shadow-pop)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">Executive report · sample layout</p>
              <p className="mt-2 text-xl font-semibold text-ink">Reducing late deliveries</p>
              <p className="text-xs text-ink-3">Project SF-XXXX · Version 3</p>
              <div className="mt-5 space-y-3 text-sm">
                {["Executive summary", "Problem statement", "Root cause analysis", "Selected solution & justification", "KPI comparison"].map((s, i) => (
                  <div key={s} className="flex items-center gap-3"><span className="w-5 text-right text-xs text-ink-3">{i + 1}.</span><span className="text-ink-2">{s}</span><span className="ml-auto h-1.5 w-16 rounded-full bg-muted" /></div>
                ))}
                <div className="mt-4 flex items-start gap-2 rounded-xl bg-warning-50 p-3 text-xs text-warning"><AlertTriangle className="mt-0.5 size-3.5" />Not available: post-implementation KPI measurements — not yet recorded.</div>
              </div>
            </div>
            <ul className="space-y-4">
              {["Six report formats: executive, management, technical, implementation, root cause and continuous improvement", "PDF and Word export with your logo, headers, footers and page numbers", "Edit any section before export; every version is kept", "Secure, expiring share links for clients and boards"].map((t) => (
                <li key={t} className="flex gap-3 text-[15px] text-ink-2"><FileText className="mt-0.5 size-5 shrink-0 text-primary" />{t}</li>
              ))}
            </ul>
          </div>
        </Section>
      </div>

      {/* Industries */}
      <Section eyebrow="Industries" title="Built for any organization that solves problems." description="Sixteen ready-made investigation templates, plus your own.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {INDUSTRIES.map((i) => (
            <div key={i.name} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-5">
              <i.icon className="mt-0.5 size-5 text-secondary" />
              <div><p className="font-medium text-ink">{i.name}</p><p className="text-[13px] text-ink-3">{i.examples}</p></div>
            </div>
          ))}
        </div>
      </Section>

      {/* Benefits */}
      <div className="bg-ink text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-3">
          {[["Evidence, not opinion", "Every finding links to its source. Hypotheses are labelled as hypotheses."], ["Decisions you can defend", "Weighted criteria, documented trade-offs and a recorded approval trail."], ["Results you can measure", "Baselines, targets and before-and-after KPI comparison built in."]].map(([t, b]) => (
            <div key={t}><p className="text-xl font-semibold">{t}</p><p className="mt-2 text-[15px] leading-relaxed text-white/70">{b}</p></div>
          ))}
        </div>
      </div>

      {/* Pricing */}
      <Section id="pricing" eyebrow="Pricing" title="Start free. Scale with your team.">
        <PricingTable />
      </Section>

      {/* FAQ */}
      <div className="bg-subtle">
        <Section eyebrow="FAQ" title="Questions, answered.">
          <div className="mx-auto max-w-3xl divide-y divide-line rounded-2xl border border-line bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink">{f.q}<CircleHelp className="size-4 text-ink-3 transition group-open:rotate-45" /></summary>
                <p className="mt-3 text-sm leading-relaxed text-ink-3">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className={cn("rounded-[28px] bg-gradient-to-br from-primary to-secondary px-8 py-14 text-center text-white")}>
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">What problem will you solve first?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">Create a free account and start your first investigation in minutes.</p>
          <Link href="/register" className={cn(buttonVariants({ size: "lg", variant: "secondary" }), "mt-8 border-0")}>Start Solving <ArrowRight /></Link>
        </div>
      </section>
    </>
  );
}
