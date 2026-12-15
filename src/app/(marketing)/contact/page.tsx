import { PageHero } from "@/components/marketing/chrome";
import { ContactForm } from "@/components/marketing/contact-form";
export const metadata = { title: "Contact" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Contact" title="Talk to us." description="Questions about plans, enterprise deployment or data protection? Send us a message." />
      <div className="mx-auto max-w-xl px-5 py-16"><ContactForm /></div>
    </>
  );
}
