// Generates src/database/schema.ts from a database that has the Supabase migrations
// applied (`pnpm db:pull`). The SQL files in supabase/migrations are the source of
// truth; this file only turns the result into TypeScript for the API.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  out: "./drizzle",
  schemaFilter: ["public"],
  // Skip the monthly trail_points partitions; the parent table covers them.
  tablesFilter: ["*", "!trail_points_*"],
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgres://postgres:postgres@localhost:5432/letsgo_test",
  },
});
