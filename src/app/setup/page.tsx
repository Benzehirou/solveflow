import { Logo } from "@/components/marketing/chrome";
export const metadata = { title: "Setup required" };
export default function Page() {
  const vars = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY, AI_GATEWAY_API_KEY or GEMINI_API_KEY (free)", "NEXT_PUBLIC_APP_URL"];
  return (
    <div className="grid min-h-screen place-items-center bg-subtle p-6">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 shadow-[var(--shadow-pop)]">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Finish setting up the platform</h1>
        <p className="mt-2 text-sm text-ink-3">The application is running, but the database and authentication service are not connected yet. Add these environment variables (see <code>.env.example</code> and the README), apply the migrations, and restart:</p>
        <ul className="mt-4 space-y-1.5">{vars.map((v) => <li key={v}><code className="rounded bg-muted px-2 py-1 text-[13px]">{v}</code></li>)}</ul>
      </div>
    </div>
  );
}
