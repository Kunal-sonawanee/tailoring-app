// Create a user or change a user's PIN.
//
//   npm run set-pin -- --target local   --user usr_owner --pin 4821
//   npm run set-pin -- --target staging --user usr_kaka --name "काका" --role staff --pin 2580
//
// --name/--role are only needed when creating a new user. Runs `wrangler d1 execute` for you.
// Requires Node 22.18+ (runs TypeScript directly).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { hashPin, newSalt } from "../worker/auth/pinHash.ts";

const SHOP_ID = "shop_stitchart";

const { values: a } = parseArgs({
  options: {
    target: { type: "string" },
    user: { type: "string" },
    pin: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "staff" },
  },
});

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

if (a.target !== "local" && a.target !== "staging") fail("--target must be local or staging (production comes in Phase 4)");
if (!a.user || !/^[a-z0-9_]{3,40}$/.test(a.user)) fail("--user must look like usr_owner (lowercase, digits, _)");
if (!a.pin || !/^\d{4,6}$/.test(a.pin)) fail("--pin must be 4–6 digits");
if (a.role !== "owner" && a.role !== "staff") fail("--role must be owner or staff");

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const salt = newSalt();
const hash = await hashPin(a.pin, salt);
const now = Date.now();

const sql = a.name
  ? `INSERT INTO users (id, shop_id, name, role, pin_hash, pin_salt, created_at, updated_at)
     VALUES (${q(a.user)}, ${q(SHOP_ID)}, ${q(a.name)}, ${q(a.role)}, ${q(hash)}, ${q(salt)}, ${now}, ${now})
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role,
       pin_hash = excluded.pin_hash, pin_salt = excluded.pin_salt, updated_at = excluded.updated_at;`
  : `UPDATE users SET pin_hash = ${q(hash)}, pin_salt = ${q(salt)}, updated_at = ${now} WHERE id = ${q(a.user)};`;

// Changing a PIN logs that user out everywhere.
const full = `${sql}\nDELETE FROM sessions WHERE user_id = ${q(a.user)};`;

const dir = mkdtempSync(join(tmpdir(), "set-pin-"));
const file = join(dir, "pin.sql");
writeFileSync(file, full, "utf8");
try {
  const args = ["wrangler", "d1", "execute", "DB", `--file=${file}`, ...(a.target === "local" ? ["--local"] : ["--remote", "--env", "staging"])];
  execFileSync("npx", args, { stdio: "inherit", shell: process.platform === "win32" });
  console.log(`✓ PIN set for ${a.user} on ${a.target}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
