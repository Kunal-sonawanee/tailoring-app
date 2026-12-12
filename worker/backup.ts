// The hourly job (cron in wrangler.jsonc). Free-tier sized: a few shops per run, so no run gets long.
// 1. Backs up shops not copied in the last 20 hours: every row of the shop, gzipped JSON in the private R2
//    bucket at backups/<shop>/<yyyy-mm-dd>.json.gz. Kept BACKUP_DAYS. Restore: scripts/restore-backup.mjs.
// 2. Empties the photo trash (worker/trash.ts) of anything older than TRASH_DAYS.
// 3. Removes expired sessions and errors older than 30 days (worker/errors.ts).
// D1's own Time Travel (any minute of the last 7 days) is the first way back; these files are the second.
import { BACKUP_TABLES, type ShopBackup } from "../shared/restore";
import { TRASH_DAYS, TRASH_PREFIX } from "./trash";
import { pruneErrors } from "./errors";
import type { Bindings } from "./types";

export const BACKUP_PREFIX = "backups/";
export const BACKUP_DAYS = 30;
const SHOPS_PER_RUN = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Copies one shop to R2. Returns the object key. */
export async function backupShop(env: Bindings, shopId: string, now = new Date()): Promise<string> {
  const tables = {} as ShopBackup["tables"];
  for (const t of BACKUP_TABLES) {
    const { results } = await env.DB.prepare(`SELECT * FROM ${t} WHERE ${t === "shops" ? "id" : "shop_id"} = ?`)
      .bind(shopId)
      .all<Record<string, unknown>>();
    tables[t] = results;
  }
  const backup: ShopBackup = { version: 1, shopId, takenAt: now.toISOString(), tables };
  const gz = await new Response(
    new Blob([JSON.stringify(backup)]).stream().pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  const key = `${BACKUP_PREFIX}${shopId}/${now.toISOString().slice(0, 10)}.json.gz`;
  await env.PHOTOS.put(key, gz, { httpMetadata: { contentType: "application/gzip" } });
  await env.DB.prepare("UPDATE shops SET last_backup_at = ? WHERE id = ?").bind(now.toISOString(), shopId).run();
  return key;
}

/** Deletes R2 objects under `prefix` uploaded before `before`. */
async function deleteOlder(bucket: R2Bucket, prefix: string, before: number): Promise<number> {
  let n = 0;
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    const old = page.objects.filter((o) => o.uploaded.getTime() < before).map((o) => o.key);
    if (old.length) await bucket.delete(old);
    n += old.length;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return n;
}

export async function hourly(env: Bindings, now = new Date()): Promise<{ backedUp: string[] }> {
  const due = new Date(now.getTime() - 20 * 60 * 60 * 1000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT id FROM shops WHERE last_backup_at IS NULL OR last_backup_at < ? ORDER BY last_backup_at LIMIT ?",
  )
    .bind(due, SHOPS_PER_RUN)
    .all<{ id: string }>();
  const backedUp: string[] = [];
  for (const { id } of results) {
    await backupShop(env, id, now);
    await deleteOlder(env.PHOTOS, `${BACKUP_PREFIX}${id}/`, now.getTime() - BACKUP_DAYS * DAY_MS);
    backedUp.push(id);
  }
  await deleteOlder(env.PHOTOS, TRASH_PREFIX, now.getTime() - TRASH_DAYS * DAY_MS);
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now.toISOString()).run();
  await pruneErrors(env, now);
  return { backedUp };
}
