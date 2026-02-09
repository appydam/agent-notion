// Agent-native output helpers
// All output follows { ok, data?, error?, hint? } pattern

export interface AgentOutput<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  hint?: string;
}

export function success<T>(data: T, hint?: string): void {
  const out: AgentOutput<T> = { ok: true, data };
  if (hint) out.hint = hint;
  console.log(JSON.stringify(out));
  process.exit(0);
}

export function fail(error: string, hint?: string): void {
  const out: AgentOutput = { ok: false, error };
  if (hint) out.hint = hint;
  console.log(JSON.stringify(out));
  process.exit(1);
}

export function list<T>(items: T[], hint?: string): void {
  const out: AgentOutput<{ items: T[]; count: number }> = {
    ok: true,
    data: { items, count: items.length }
  };
  if (hint) out.hint = hint;
  console.log(JSON.stringify(out));
  process.exit(0);
}

export async function wrap<T>(
  fn: () => Promise<T>,
  errorHint?: string
): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    fail(msg, errorHint);
    throw e; // unreachable but TS needs it
  }
}
