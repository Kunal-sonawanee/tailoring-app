import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { authRoutes } from "./routes/auth";
import { customerRoutes } from "./routes/customers";
import { measurementRoutes } from "./routes/measurements";
import { garmentRoutes } from "./routes/garments";
import { requireSession } from "./auth/session";
import { nightlyCleanup } from "./cleanup";
import type { AppEnv, Bindings } from "./types";

export const app = new Hono<AppEnv>().basePath("/api");

app.use("*", async (c, next) => {
  c.set("db", drizzle(c.env.DB, { schema }));
  await next();
  c.header("Cache-Control", "no-store");
});

app.route("/auth", authRoutes);

app.use("/customers/*", requireSession);
app.use("/measurements/*", requireSession);
app.use("/garment-types/*", requireSession);
app.route("/customers", customerRoutes);
app.route("/measurements", measurementRoutes);
app.route("/garment-types", garmentRoutes);

app.notFound((c) => c.json({ error: "not_found" }, 404));

// Never echo request data into logs: only the route and error name.
app.onError((err, c) => {
  console.error(`API error on ${c.req.method} ${c.req.routePath}: ${err.name}: ${err.message}`);
  return c.json({ error: "server_error" }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(nightlyCleanup(drizzle(env.DB, { schema })));
  },
} satisfies ExportedHandler<Bindings>;
