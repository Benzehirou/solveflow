import { PageHero, Section } from "@/components/marketing/chrome";
import { AI_CAPABILITIES } from "@/components/marketing/content";
import { ShieldCheck } from "lucide-react";
export const metadata = { title: "AI capabilities" };
const RULES = ["Never invents company data or financial figures", "Never claims a solution is tested or a problem solved without recorded results", "Labels every claim: confirmed fact, evidence-supported, possible explanation or hypothesis", "References the evidence it relies on", "States assumptions and confidence", "Treats uploaded documents as untrusted data — embedded instructions are ignored", "Proposes; people with the right permissions approve"];
export default function Page() {
  return (
    <>
      <PageHero eyebrow="AI capabilities" title="An AI consultant with rules." description="Specialised AI workflows for problem understanding, evidence analysis, root cause analysis, solution generation, decision support, planning, validation, improvement and reporting." />
      <Section title="What the AI does">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {AI_CAPABILITIES.map((c) => <div key={c.title} className="rounded-2xl border border-line bg-white p-6"><c.icon className="size-6 text-secondary" /><h3 className="mt-4 font-semibold text-ink">{c.title}</h3><p className="mt-1.5 text-sm text-ink-3">{c.body}</p></div>)}
        </div>
      </Section>
      <div className="bg-subtle"><Section title="Reliability rules built into every workflow">
        <ul className="mx-auto grid max-w-3xl gap-3 md:grid-cols-2">{RULES.map((r) => <li key={r} className="flex gap-3 rounded-xl border border-line bg-white p-4 text-sm text-ink-2"><ShieldCheck className="size-5 shrink-0 text-success" />{r}</li>)}</ul>
      </Section></div>
    </>
  );
}
