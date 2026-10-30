import type { D1Migration } from "@cloudflare/vitest-plugin";

declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      SHOP_ID: string;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
