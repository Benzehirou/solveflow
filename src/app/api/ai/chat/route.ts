import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { runStageTurn } from "@/lib/ai/orchestrator";
import { AiUnavailableError, AiOutputError } from "@/lib/ai/provider";
import { LimitError, RateLimitError, logError } from "@/lib/billing/usage";

export const maxDuration = 60;

const body = z.object({
  projectId: z.string().uuid(),
  stage: z.number().int().min(1).max(8),
  message: z.string().trim().min(1).max(6000),
  regenerate: z.boolean().optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try {
    const out = await runStageTurn({ supabase: session.supabase, userId: session.user.id, ...parsed.data, stage: parsed.data.stage as 1 });
    return NextResponse.json(out);
  } catch (e) {
    if (e instanceof AiUnavailableError) return NextResponse.json({ error: e.message, code: "ai_unavailable" }, { status: 503 });
    if (e instanceof LimitError) return NextResponse.json({ error: e.message, code: "limit" }, { status: 402 });
    if (e instanceof RateLimitError) return NextResponse.json({ error: e.message }, { status: 429 });
    if (e instanceof AiOutputError) return NextResponse.json({ error: e.message }, { status: 502 });
    const status = (e as { status?: number }).status;
    if (status === 403) return NextResponse.json({ error: (e as Error).message }, { status: 403 });
    await logError("api.ai.chat", e, { projectId: parsed.data.projectId, stage: parsed.data.stage });
    return NextResponse.json({ error: "The AI assistant could not respond. Please try again." }, { status: 500 });
  }
}
