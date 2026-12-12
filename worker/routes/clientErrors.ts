// POST /api/client-error: the app on the phone reports a crash (screen + error name only), so the admin
// dashboard shows problems the tailor never mentions. The shop comes from the session, never from the body.
import { Hono } from "hono";
import { clientErrorSchema } from "../../shared/schemas";
import { readJson } from "../validate";
import { APP_ERRORS_PER_HOUR, logError } from "../errors";
import type { AppEnv } from "../types";

export const clientErrorRoutes = new Hono<AppEnv>();

clientErrorRoutes.post("/", async (c) => {
  const input = await readJson(c, clientErrorSchema);
  if (!input.ok) return input.res;
  const shopId = c.var.auth.shopId;
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = await c.env.DB.prepare("SELECT count(*) AS n FROM error_log WHERE shop_id = ? AND source = 'app' AND at >= ?")
    .bind(shopId, hourAgo)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) < APP_ERRORS_PER_HOUR) {
    await logError(c.env, { shopId, source: "app", route: input.data.route, name: input.data.name });
  }
  return c.body(null, 204);
});
