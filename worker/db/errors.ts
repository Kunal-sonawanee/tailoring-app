/** True for a UNIQUE constraint failure. Drizzle wraps D1's error, so look at the cause too. */
export function isUniqueError(e: unknown): boolean {
  for (let err: unknown = e; err; err = (err as { cause?: unknown }).cause) {
    if (String((err as Error).message ?? err).includes("UNIQUE")) return true;
  }
  return false;
}
