import type { Context } from "hono";
import type { z } from "zod";

type Result<T> = { ok: true; data: T } | { ok: false; res: Response };

/** Parses the JSON body with a Zod schema. On failure: 400 with the names of the bad fields. */
export async function readJson<S extends z.ZodType>(c: Context, schema: S): Promise<Result<z.output<S>>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return { ok: true, data: parsed.data };
  const fields = [...new Set(parsed.error.issues.map((i) => i.path.join(".")).filter(Boolean))];
  return { ok: false, res: c.json({ error: "invalid_input", fields }, 400) };
}
