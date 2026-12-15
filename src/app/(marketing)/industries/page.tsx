import { PageHero, Section } from "@/components/marketing/chrome";
import { INDUSTRIES } from "@/components/marketing/content";
import { SYSTEM_TEMPLATES } from "@/lib/templates/catalog";
export const metadata = { title: "Industries" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Industries" title="One method. Every industry." description="The same disciplined approach works for manufacturing defects, customer complaints, staff turnover or IT outages." />
      <Section title="Where teams use SolveFlow">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{INDUSTRIES.map((i) => <div key={i.name} className="flex gap-3 rounded-2xl border border-line bg-white p-5"><i.icon className="size-5 text-secondary" /><div><p className="font-medium">{i.name}</p><p className="text-[13px] text-ink-3">{i.examples}</p></div></div>)}</div>
      </Section>
      <div className="bg-subtle"><Section title="Ready-made templates" description="Each template includes suggested questions, KPIs, analysis tools, data to collect, root-cause categories and evaluation criteria.">
        <div className="flex flex-wrap justify-center gap-2">{SYSTEM_TEMPLATES.map((t) => <span key={t.slug} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink-2">{t.name}</span>)}</div>
      </Section></div>
    </>
  );
}
