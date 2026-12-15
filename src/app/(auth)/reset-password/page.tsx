import { ResetForm } from "@/components/auth-forms";
export const metadata = { title: "Choose a new password" };
export default function Page() {
  return (<><h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1><p className="mb-6 mt-1 text-sm text-ink-3">You&apos;ll be signed in afterwards.</p><ResetForm /></>);
}
