import { defineConfig } from "drizzle-kit";

// Only used to GENERATE SQL migrations from worker/db/schema.ts.
// Migrations are applied with wrangler (npm run db:migrate:local).
export default defineConfig({
  dialect: "sqlite",
  schema: "./worker/db/schema.ts",
  out: "./migrations",
});
