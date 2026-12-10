// Copies every shop's data and photos from the live app to this computer: the independent backup.
// It survives even if the Cloudflare account is lost, locked or a bucket is deleted by mistake.
//
//   set KANTEX_URL=https://<the app's address>
//   set KANTEX_ADMIN_SECRET=<the admin secret>        (never put it in the repo or in a file inside it)
//   node scripts/pull-backup.mjs [folder] [--no-fresh] [--no-photos] [--trash] [--full-sql]
//
// folder      where to keep the copy; default: %USERPROFILE%\KantexBackups. Put it inside your Google Drive
//             folder to get a second copy off this PC as well. Never inside this project folder.
// --no-fresh  don't ask the server for a fresh backup of each shop first
// --no-photos skip photos and logos
// --trash     also copy deleted photos still in the 30-day trash
// --full-sql  also save a full SQL export of the database (needs `npx wrangler login` on this PC)
//
// Only downloads what is new (photos never change under the same name), checks every backup file can be
// read, and keeps all files: the PC copy is not limited to 30 days. Exit code 1 if anything needs attention.
// Read-only on the server except "fresh backup", which only writes a new backup file.
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { gunzipSync } from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const BASE = (process.env.KANTEX_URL ?? "").replace(/\/+$/, "");
const SECRET = process.env.KANTEX_ADMIN_SECRET ?? "";
const OUT = resolve(args.find((a) => !a.startsWith("--")) ?? join(homedir(), "KantexBackups"));
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");

if (!BASE || !SECRET) {
  console.error("Set KANTEX_URL and KANTEX_ADMIN_SECRET first (see the top of this file).");
  process.exit(2);
}
if ((OUT + sep).startsWith(REPO + sep)) {
  console.error(`Refusing to save customer data inside the project folder (${REPO}). Choose another folder.`);
  process.exit(2);
}

const problems = [];
const headers = { authorization: `Bearer ${SECRET}` };
async function admin(method, path) {
  const r = await fetch(`${BASE}/api/admin${path}`, { method, headers });
  if (r.status === 404 && path === "/backup-status") throw new Error("Not allowed: check KANTEX_URL and KANTEX_ADMIN_SECRET.");
  if (!r.ok) throw new Error(`${method} ${path.split("?")[0]} → ${r.status}`);
  return r;
}

/** A server key → a path inside OUT (never outside it). */
function localPath(key) {
  const p = resolve(OUT, ...key.split("/"));
  if (!p.startsWith(OUT + sep)) throw new Error(`unsafe key ${key}`);
  return p;
}

/** Downloads everything under `prefix` that isn't here yet (or has a different size). */
async function mirror(prefix) {
  let cursor = "";
  let got = 0;
  let had = 0;
  const fresh = [];
  do {
    const page = await (await admin("GET", `/objects?prefix=${encodeURIComponent(prefix)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)).json();
    for (const o of page.objects) {
      const file = localPath(o.key);
      if (existsSync(file) && statSync(file).size === o.size) {
        had++;
        continue;
      }
      try {
        mkdirSync(dirname(file), { recursive: true });
        const r = await admin("GET", `/object?key=${encodeURIComponent(o.key)}`);
        const tmp = `${file}.part`;
        await pipeline(Readable.fromWeb(r.body), createWriteStream(tmp));
        if (statSync(tmp).size !== o.size) throw new Error("size differs");
        renameSync(tmp, file);
        got++;
        fresh.push(o.key);
      } catch (e) {
        problems.push(`download ${o.key}: ${e.message}`);
      }
    }
    cursor = page.cursor;
  } while (cursor);
  console.log(`  ${prefix.padEnd(9)} ${got} new, ${had} already here`);
  return fresh;
}

/** Opens a backup file and checks it is whole. Returns its row counts. */
function check(key) {
  const b = JSON.parse(gunzipSync(readFileSync(localPath(key))).toString("utf8"));
  if (b.version !== 1 || !key.startsWith(`backups/${b.shopId}/`) || !b.tables?.shops?.length) throw new Error("not a whole shop backup");
  return Object.fromEntries(Object.entries(b.tables).map(([t, rows]) => [t, rows.length]));
}

async function main() {
const started = new Date();
console.log(`Kantex backup → ${OUT}`);
mkdirSync(OUT, { recursive: true });

// 1. Which shops, and is any shop's nightly backup late?
const { shops } = await (await admin("GET", "/backup-status")).json();
console.log(`${shops.length} shop(s)`);
// All late = the hourly job isn't running at all; say that once. Some late = name them.
const late = shops.filter((s) => s.late);
if (late.length && late.length === shops.length) {
  problems.push(`the automatic backup is not running: no shop was copied in the last day. Check the cron trigger in the Cloudflare dashboard (Workers → kantex-tailor → Settings → Triggers).`);
} else {
  for (const s of late) problems.push(`shop "${s.name}" (${s.id}): automatic backup late (last: ${s.lastBackupAt ?? "never"})`);
}

// 2. A fresh backup of every shop, so this copy is up to the minute.
if (!flag("--no-fresh")) {
  for (const s of shops) {
    try {
      await admin("POST", `/backup-now?shop=${encodeURIComponent(s.id)}`);
    } catch (e) {
      problems.push(`fresh backup of "${s.name}": ${e.message}`);
    }
  }
  console.log("  fresh backups made");
}

// 3. Download.
const newBackups = await mirror("backups/");
if (!flag("--no-photos")) await mirror("shops/");
if (flag("--trash")) await mirror("trash/");

// 4. Check: every new backup file, and each shop's latest, must open and be whole.
const latest = new Map();
for (const s of shops) {
  const today = `backups/${s.id}/${started.toISOString().slice(0, 10)}.json.gz`;
  if (existsSync(localPath(today))) latest.set(s.id, today);
  else problems.push(`shop "${s.name}": no backup from today on this PC`);
}
const lines = [];
for (const key of new Set([...newBackups, ...latest.values()])) {
  try {
    const n = check(key);
    if ([...latest.values()].includes(key)) {
      const s = shops.find((x) => key.startsWith(`backups/${x.id}/`));
      lines.push(`${s?.name ?? key}: ${n.customers} customers, ${n.orders} orders, ${n.order_photos} photos, ${n.audit_log ?? 0} history`);
    }
  } catch (e) {
    problems.push(`backup ${key} can't be read: ${e.message}`);
  }
}
for (const l of lines) console.log(`  ✓ ${l}`);

// 5. Optional: the whole database as SQL (a second, different kind of copy).
if (flag("--full-sql")) {
  const file = join(OUT, "sql", `kantex-tailor-${started.toISOString().slice(0, 10)}.sql`);
  mkdirSync(dirname(file), { recursive: true });
  try {
    execFileSync("npx", ["wrangler", "d1", "export", "kantex-tailor", "--remote", "--output", file], { cwd: REPO, stdio: "inherit", shell: true });
    console.log(`  full SQL export → ${file}`);
  } catch {
    problems.push("full SQL export failed (is `npx wrangler login` done on this PC?)");
  }
}

// 6. Summary, also saved next to the files.
const summary = [
  `Kantex backup ${started.toISOString()} from ${BASE}`,
  ...lines,
  problems.length ? `PROBLEMS (${problems.length}):` : "All good.",
  ...problems.map((p) => `  ! ${p}`),
].join("\n");
writeFileSync(join(OUT, "LAST-RUN.txt"), summary + "\n");
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.map((p) => `  ! ${p}`).join("\n")}` : "\nAll good.");
process.exitCode = problems.length ? 1 : 0;
}

main().catch((e) => {
  const offline = e.message === "fetch failed" ? ` (can't reach ${BASE}: check the internet and KANTEX_URL)` : "";
  console.error(`Backup failed: ${e.message}${offline}`);
  process.exitCode = 2;
});
