import { PageHero } from "@/components/marketing/chrome";
export const metadata = { title: "Terms and Conditions" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Terms and Conditions" description="The rules for using the service." />
      <article className="prose-sf mx-auto max-w-3xl space-y-4 px-5 py-14 text-[15px] leading-relaxed text-ink-2">
        <p className="rounded-xl bg-warning-50 p-4 text-sm text-warning">Template text. Have these terms reviewed by qualified counsel before launch.</p>
        <h3>The service</h3><p>The platform provides tools and AI assistance for business problem solving and decision support. AI output is advisory and may be incomplete or incorrect; you remain responsible for decisions made using the service.</p>
        <h3>Accounts</h3><p>You are responsible for activity under your account and for keeping credentials secure. Organization administrators control access for their members.</p>
        <h3>Your content</h3><p>You retain ownership of content you upload or create. You grant us the rights needed to host and process it to provide the service.</p>
        <h3>Acceptable use</h3><p>Do not upload unlawful content, attempt to access other customers&apos; data, interfere with the service or misuse the AI features.</p>
        <h3>Subscriptions</h3><p>Paid plans renew automatically until cancelled. Usage limits apply per plan.</p>
        <h3>Liability</h3><p>To the extent permitted by law, the service is provided “as is” and our liability is limited to fees paid in the preceding twelve months.</p>
      </article>
    </>
  );
}
