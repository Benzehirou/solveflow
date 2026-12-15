// Forward-pass scheduling for AI-proposed task plans: each task starts the day after its last dependency ends.

export type PlanTask = { ref: string; duration_days: number; depends_on: string[] };
export type Scheduled = { ref: string; start: string; end: string };

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function schedule(tasks: PlanTask[], startIso: string): Scheduled[] {
  const byRef = new Map(tasks.map((t) => [t.ref, t]));
  const done = new Map<string, Scheduled>();
  const visiting = new Set<string>();
  const visit = (ref: string): Scheduled => {
    const hit = done.get(ref);
    if (hit) return hit;
    if (visiting.has(ref)) throw new Error(`Circular dependency involving ${ref}`);
    visiting.add(ref);
    const t = byRef.get(ref)!;
    const deps = t.depends_on.filter((d) => byRef.has(d) && d !== ref).map(visit);
    const start = deps.length ? addDays(deps.map((d) => d.end).sort().at(-1)!, 1) : startIso;
    const s = { ref, start, end: addDays(start, Math.max(1, t.duration_days) - 1) };
    visiting.delete(ref);
    done.set(ref, s);
    return s;
  };
  return tasks.map((t) => visit(t.ref));
}

/** Detects whether adding edge task->dependsOn would create a cycle. */
export function wouldCreateCycle(edges: { task_id: string; depends_on_id: string }[], taskId: string, dependsOnId: string): boolean {
  if (taskId === dependsOnId) return true;
  const adj = new Map<string, string[]>();
  for (const e of edges) adj.set(e.task_id, [...(adj.get(e.task_id) ?? []), e.depends_on_id]);
  const stack = [dependsOnId];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(adj.get(cur) ?? []));
  }
  return false;
}
