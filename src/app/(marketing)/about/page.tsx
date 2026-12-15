import { PageHero, Section } from "@/components/marketing/chrome";
export const metadata = { title: "About" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="About" title="Better decisions, made the right way." description="We believe most business problems are solved badly not because people lack ideas, but because they jump to solutions before understanding causes." />
      <Section title="Our principles">
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-3">
          {[["Evidence first", "Facts, hypotheses and assumptions are always kept apart."], ["People decide", "AI accelerates thinking; accountable people make the decisions."], ["Measure everything", "A solution isn't finished until results show it works."]].map(([t, b]) => (
            <div key={t} className="rounded-2xl border border-line bg-white p-6"><p className="font-semibold">{t}</p><p className="mt-1.5 text-sm text-ink-3">{b}</p></div>
          ))}
        </div>
      </Section>
    </>
  );
}
