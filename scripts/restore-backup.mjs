// Makes SQL from one shop backup, to put its rows back. Only reads the file and prints SQL; it changes nothing.
//   1. npx wrangler r2 object get kantex-tailor-photos/backups/<shopId>/<yyyy-mm-dd>.json.gz --remote --file backup.json.gz
//   2. node scripts/restore-backup.mjs backup.json.gz > restore.sql
//   3. Read restore.sql, then (with Kunal's yes): npx wrangler d1 execute kantex-tailor --remote --file restore.sql
// Rows are upserted: the backup's version of each row wins, newer rows stay. See docs/DATA-SAFETY.md.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { restoreStatements } from "../shared/restore.ts";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/restore-backup.mjs <backup.json.gz>");
  process.exit(1);
}
const raw = readFileSync(file);
const backup = JSON.parse((file.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8"));
console.error(`Shop ${backup.shopId}, taken ${backup.takenAt}`);
for (const [t, rows] of Object.entries(backup.tables)) console.error(`  ${t}: ${rows.length} rows`);
process.stdout.write(restoreStatements(backup).join("\n") + "\n");
