import type { D1Migration } from "@cloudflare/vitest-plugin";

declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      PHOTOS: R2Bucket;
      ADMIN_SECRET: string;
      TEST_MIGRATIONS: D1Migration[];
    }
  }
}
