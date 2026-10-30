// Builds with the "staging" Wrangler environment and deploys it (stitch-art-staging.<you>.workers.dev).
// Never deploys production: production gets its own script in Phase 4.
import { execSync } from "node:child_process";

const env = { ...process.env, CLOUDFLARE_ENV: "staging" };
execSync("npx vite build", { stdio: "inherit", env });
execSync("npx wrangler deploy", { stdio: "inherit", env });
