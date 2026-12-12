import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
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
import { hourly } from "./backup";
import { logError } from "./errors";
import { clientErrorRoutes } from "./routes/clientErrors";
import { MAX_PHOTO_BYTES } from "../shared/schemas";
import type { AppEnv } from "./types";

export const app = new Hono<AppEnv>().basePath("/api");

// Security headers on every API answer (the app's pages get theirs from public/_headers).
app.use(
  "*",
  secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    strictTransportSecurity: "max-age=31536000; includeSubDomains",
    referrerPolicy: "no-referrer",
    xFrameOptions: "DENY",
    crossOriginResourcePolicy: "same-origin",
  }),
);

// Writes only from this app's own pages. A form or script on another site can't post here
// (the cookie is SameSite=Lax too; this is a second lock). Tools without a browser send no Origin.
app.use("*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    const site = c.req.header("sec-fetch-site");
    if ((origin && origin !== new URL(c.req.url).origin) || site === "cross-site") return c.json({ error: "forbidden" }, 403);
  }
  await next();
});

// Size limits before anything is read: photos and the logo up to MAX_PHOTO_BYTES, everything else 128 KB.
const isUpload = (path: string, method: string) =>
  (method === "POST" && /^\/api\/orders\/[^/]+\/photos$/.test(path)) || (method === "PUT" && path === "/api/shop/logo");
app.use("*", (c, next) =>
  bodyLimit({
    maxSize: isUpload(c.req.path, c.req.method) ? MAX_PHOTO_BYTES : 128 * 1024,
    onError: (c) => c.json({ error: isUpload(c.req.path, c.req.method) ? "photo_too_big" : "too_big" }, 413),
  })(c, next),
);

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
// Errors from the app on the phone: before the read-only lock, so a locked shop's errors still arrive.
app.route("/client-error", clientErrorRoutes);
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
app.onError(async (err, c) => {
  console.error(`API error on ${c.req.method} ${c.req.routePath}: ${err.name}`);
  await logError(c.env, { shopId: c.var.auth?.shopId ?? null, source: "api", route: `${c.req.method} ${c.req.routePath}`, name: err.name });
  return c.json({ error: "server_error" }, 500);
});

export default {
  fetch: app.fetch,
  // Hourly: backups, photo trash, old sessions (worker/backup.ts). Only route + error name are logged.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      hourly(env).catch(async (e: Error) => {
        console.error(`Cron error: ${e.name}`);
        await logError(env, { shopId: null, source: "cron", route: "hourly", name: e.name });
        throw e;
      }),
    );
  },
} satisfies ExportedHandler<AppEnv["Bindings"]>;
