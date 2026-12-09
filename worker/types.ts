import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "./db/schema";
import type { ShopRow } from "./db/schema";

export type Bindings = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  ADMIN_SECRET?: string;
  DEV_INSECURE_COOKIE?: string;
};

/** Set by requireSession. shopId comes ONLY from the session, never from the client. */
export type Auth = { userId: string; shopId: string; role: "owner" | "staff"; tokenHash: string };

export type AppEnv = {
  Bindings: Bindings;
  Variables: { db: DrizzleD1Database<typeof schema>; auth: Auth; shop: ShopRow };
};
