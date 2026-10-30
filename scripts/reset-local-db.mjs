// Deletes the LOCAL D1 database only (.wrangler/state/v3/d1). Never touches Cloudflare.
import { rmSync } from "node:fs";

rmSync(".wrangler/state/v3/d1", { recursive: true, force: true });
console.log("✓ local D1 deleted — re-applying migrations and seed…");
