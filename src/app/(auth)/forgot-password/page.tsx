import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";
export const metadata = { title: "Reset password" };
export default function Page() {
  return (<><h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1><p className="mb-6 mt-1 text-sm text-ink-3">We&apos;ll email you a secure link.</p><ForgotForm /><p className="mt-6 text-center text-sm"><Link href="/login" className="text-primary">Back to log in</Link></p></>);
}
