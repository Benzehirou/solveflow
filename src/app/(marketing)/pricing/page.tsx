import { PageHero, Section } from "@/components/marketing/chrome";
import { PricingTable } from "@/components/marketing/pricing";

/** Plans are edited in the admin panel; refresh the public price list every 5 minutes. */
export const revalidate = 300;
export const metadata = { title: "Pricing" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans that grow with you." description="Start free with one project. Upgrade when you need more projects, AI capacity, document intelligence or team collaboration." />
      <Section title="Plans"><PricingTable /></Section>
      <p className="mx-auto -mt-10 max-w-6xl px-5 pb-16 text-center text-xs text-ink-3">Prices in USD, excluding applicable taxes. Plans and limits are configured by the platform administrator.</p>
    </>
  );
}
