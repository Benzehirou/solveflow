"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/ui/client";
import { acceptInvitation } from "@/server/actions/org";
export function AcceptInvite({ token }: { token: string }) {
  const { exec, pending } = useAction();
  const router = useRouter();
  return <Button className="mt-6 w-full" loading={pending} onClick={() => exec(() => acceptInvitation(token), { success: "Welcome to the team!", onSuccess: () => router.push("/app/company") })}>Accept invitation</Button>;
}
