import { PageHero, Section } from "@/components/marketing/chrome";
import { FEATURES } from "@/components/marketing/content";
export const metadata = { title: "Features" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Features" title="Everything you need to solve problems properly." description="One platform for investigation, analysis, decisions, execution and measurement — with the permissions and audit trail organizations need." />
      <Section title="Platform capabilities">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div id={f.id} key={f.id} className="scroll-mt-24 rounded-2xl border border-line bg-white p-6">
              <f.icon className="size-6 text-primary" />
              <h3 className="mt-4 font-semibold text-ink">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-3">{f.body}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
