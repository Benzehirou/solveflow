import { PageHero } from "@/components/marketing/chrome";
export const metadata = { title: "Privacy Policy" };
export default function Page() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Privacy Policy" description="How we collect, use and protect your information." />
      <article className="prose-sf mx-auto max-w-3xl space-y-4 px-5 py-14 text-[15px] leading-relaxed text-ink-2">
        <p className="rounded-xl bg-warning-50 p-4 text-sm text-warning">Template text. Have this policy reviewed by qualified counsel for your jurisdiction (e.g. UAE Federal Decree-Law No. 45 of 2021 on Personal Data Protection, DIFC/ADGM regulations, GDPR) before launch.</p>
        <h3>Data we collect</h3><p>Account data (name, email, job title, organization), project content you create or upload, usage data (AI requests, storage, exports) and technical logs needed to secure the service.</p>
        <h3>How we use it</h3><p>To provide the service, enforce plan limits, secure accounts, provide support and improve the product. Project content is processed by our AI provider solely to generate responses you request.</p>
        <h3>AI processing</h3><p>When you use AI features, relevant content from the current project is sent to our AI provider (OpenAI) under its API data-usage terms. Content from other projects or organizations is never included.</p>
        <h3>Storage and security</h3><p>Data is stored in managed PostgreSQL and private object storage with row-level access control, encryption in transit and at rest, and audit logging.</p>
        <h3>Your rights</h3><p>You can export your data and delete your account at any time from Settings. Contact us to exercise any other right available to you.</p>
        <h3>Retention</h3><p>We keep data while your account is active. Deleted projects and accounts are removed from production systems; backups roll off according to our backup schedule.</p>
        <h3>Contact</h3><p>Use the contact page for privacy enquiries.</p>
      </article>
    </>
  );
}
