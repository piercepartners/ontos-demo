export type ClosableServer = {
  close(callback?: (err?: Error) => void): unknown;
  closeIdleConnections?(): void;
  closeAllConnections?(): void;
};

export type ShutdownSteps = {
  server?: ClosableServer;
  closeDatabase: () => Promise<void>;
  graceMs: number;
  log?: (message: string) => void;
};

export async function shutDownInOrder(steps: ShutdownSteps): Promise<number> {
  const log = steps.log ?? ((m: string) => console.log(m));
  let drained = true;
  if (steps.server) {
    const server = steps.server;
    drained = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), steps.graceMs);
      server.close(() => {
        clearTimeout(timer);
        resolve(true);
      });
      server.closeIdleConnections?.();
    });
    if (drained) {
      log("[process] HTTP server closed cleanly.");
    } else {
      log(`[process] Requests still running after ${steps.graceMs} ms were cut off.`);
      server.closeAllConnections?.();
    }
  }
  try {
    await steps.closeDatabase();
    log("[process] Drained and closed MySQL connection pool.");
  } catch (err) {
    log(`[process] Error closing database connection pool: ${err instanceof Error ? err.message : String(err)}`);
  }
  return drained ? 0 : 1;
}
