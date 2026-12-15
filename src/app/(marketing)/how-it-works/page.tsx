import { PageHero, Section } from "@/components/marketing/chrome";
import { MethodologyExplorer } from "@/components/methodology-wheel";
import { STAGES } from "@/lib/stages";
export const metadata = { title: "How it works" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="How it works" title="A structured path from problem to proof." description="SolveFlow follows an eight-stage continuous-improvement methodology. Each stage has a clear question, purpose, AI support and a deliverable you approve." />
      <Section title="The cycle"><MethodologyExplorer /></Section>
      <div className="bg-subtle"><Section title="What happens in each stage">
        <div className="grid gap-4 md:grid-cols-2">
          {STAGES.map((s) => (
            <div key={s.n} className="rounded-2xl border border-line bg-white p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Stage {s.roman} · {s.question}</p>
              <h3 className="mt-1 text-lg font-semibold text-ink">{s.name}</h3>
              <p className="mt-2 text-sm text-ink-3">{s.purpose}</p>
              <p className="mt-3 text-[13px] font-medium text-ink-2">Complete when:</p>
              <ul className="mt-1 list-disc pl-5 text-[13px] text-ink-3">{s.completion.map((c) => <li key={c}>{c}</li>)}</ul>
              <p className="mt-3 text-[13px] text-ink-2"><span className="font-medium">Deliverable:</span> {s.deliverable}</p>
            </div>
          ))}
        </div>
      </Section></div>
    </>
  );
}
