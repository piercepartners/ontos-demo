function causes(err: unknown): { code?: string; errno?: number; sqlState?: string }[] {
  const out: { code?: string; errno?: number; sqlState?: string }[] = [];
  for (let e: unknown = err, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    out.push(e as { code?: string; errno?: number; sqlState?: string });
  }
  return out;
}

export function isDeadlock(err: unknown): boolean {
  return causes(err).some((x) => x.code === "ER_LOCK_DEADLOCK" || x.errno === 1213);
}

export function isDuplicateKey(err: unknown): boolean {
  return causes(err).some((x) => x.code === "ER_DUP_ENTRY" || x.errno === 1062);
}

export function isDataError(err: unknown): boolean {
  return causes(err).some((x) => typeof x.sqlState === "string" && /^2[23]/.test(x.sqlState));
}

export async function withDeadlockRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (err) {
      if (i >= attempts || !isDeadlock(err)) throw err;
      await new Promise((r) => setTimeout(r, 20 * i + Math.random() * 30));
    }
  }
}
