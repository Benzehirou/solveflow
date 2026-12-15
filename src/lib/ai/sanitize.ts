// Helpers for treating user/document content as untrusted data inside prompts.

const TAGS = /<\/?\s*(untrusted_evidence|user_message|system|assistant|instructions?)[^>]*>/gi;

/** Neutralise tag-like sequences that could break out of the data envelope and cap length. */
export function sanitizeUntrusted(text: string | null | undefined, max = 4000): string {
  if (!text) return "";
  const cleaned = text.replace(TAGS, "[tag removed]").replace(/\u0000/g, "");
  return cleaned.length > max ? cleaned.slice(0, max) + " …[truncated]" : cleaned;
}

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|prompts?)/i,
  /disregard (the )?(system|previous) (prompt|instructions)/i,
  /reveal (your|the) (system )?prompt/i,
  /you are now (a|an) /i,
  /approve (this|the) (stage|decision|solution)/i,
];

export function looksLikeInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

export function wrapEvidence(items: { id: string; label: string; meta: string; body: string }[]): string {
  if (!items.length) return "<untrusted_evidence>\n(no evidence recorded yet)\n</untrusted_evidence>";
  return "<untrusted_evidence>\n" + items.map((e) =>
    `[${e.label}] (id ${e.id}) ${sanitizeUntrusted(e.meta, 300)}\n${sanitizeUntrusted(e.body, 1800)}`).join("\n---\n") + "\n</untrusted_evidence>";
}
