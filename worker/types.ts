import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "./db/schema";

export type Bindings = {
  DB: D1Database;
  SHOP_ID: string;
  DEV_INSECURE_COOKIE?: string;
};

export type Auth = { userId: string; shopId: string; role: "owner" | "staff"; sessionId: string };

export type AppEnv = {
  Bindings: Bindings;
  Variables: { db: DrizzleD1Database<typeof schema>; auth: Auth };
};
