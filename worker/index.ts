import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { authRoutes } from "./routes/auth";
import { adminRoutes } from "./routes/admin";
import { dashboardRoutes } from "./routes/dashboard";
import { meRoutes } from "./routes/me";
import { customerRoutes } from "./routes/customers";
import { orderRoutes } from "./routes/orders";
import { orderPhotoRoutes, photoRoutes } from "./routes/photos";
import { staffRoutes } from "./routes/staff";
import { planGuard, requireSession } from "./auth/session";
import type { AppEnv } from "./types";

export const app = new Hono<AppEnv>().basePath("/api");

app.use("*", async (c, next) => {
  c.set("db", drizzle(c.env.DB, { schema }));
  await next();
  if (!c.res.headers.has("cache-control")) c.header("Cache-Control", "no-store");
});

// Public: sign-up, login, logout. Admin: protected by ADMIN_SECRET.
app.route("/auth", authRoutes);
app.route("/admin", adminRoutes);

// Everything else needs a session (tenancy) and respects the read-only lock.
const isPublic = (path: string) => path.startsWith("/api/auth/") || path.startsWith("/api/admin/");
app.use("*", (c, next) => (isPublic(c.req.path) ? next() : requireSession(c, next)));
app.use("*", (c, next) => (isPublic(c.req.path) ? next() : planGuard(c, next)));
app.route("/", meRoutes);
app.route("/", dashboardRoutes);
app.route("/customers", customerRoutes);
app.route("/orders", orderRoutes);
app.route("/orders", orderPhotoRoutes);
app.route("/photos", photoRoutes);
app.route("/staff", staffRoutes);

app.notFound((c) => c.json({ error: "not_found" }, 404));

// Never put request data into logs: only the method, route and error name.
app.onError((err, c) => {
  console.error(`API error on ${c.req.method} ${c.req.routePath}: ${err.name}`);
  return c.json({ error: "server_error" }, 500);
});

export default { fetch: app.fetch } satisfies ExportedHandler<AppEnv["Bindings"]>;
