// Turns a shop backup (worker/backup.ts) into SQL that puts its rows back. Pure: used by the restore script
// (scripts/restore-backup.mjs) and by the tests. Rows are upserted, never deleted, so anything made after
// the backup stays; the backup's version of each row wins.

/** Parents before children, so foreign keys hold. */
export const BACKUP_TABLES = ["shops", "users", "staff", "customers", "orders", "order_photos", "audit_log", "error_log"] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

export type ShopBackup = {
  version: 1;
  shopId: string;
  takenAt: string;
  tables: Record<BackupTable, Record<string, unknown>[]>;
};

function sqlValue(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("bad number in backup");
    return String(v);
  }
  if (typeof v === "boolean") return v ? "1" : "0";
  return `'${String(v).replace(/'/g, "''")}'`;
}

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`bad column name in backup: ${s}`);
  return s;
};

/** One INSERT … ON CONFLICT(id) DO UPDATE per row. */
export function restoreStatements(b: ShopBackup): string[] {
  if (b.version !== 1) throw new Error("unknown backup version");
  const out: string[] = [];
  for (const table of BACKUP_TABLES) {
    for (const row of b.tables[table] ?? []) {
      const cols = Object.keys(row).map(ident);
      const updates = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`);
      out.push(
        `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((c) => sqlValue(row[c])).join(", ")})` +
          ` ON CONFLICT(id) DO ${updates.length ? `UPDATE SET ${updates.join(", ")}` : "NOTHING"};`,
      );
    }
  }
  return out;
}
