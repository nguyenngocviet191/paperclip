import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit configuration for SQLite
 * Use this config for SQLite migration generation
 * Run with: pnpm generate:sqlite
 */
export default defineConfig({
  schema: "./dist/schema/sqlite/*.js",
  out: "./src/migrations/sqlite",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.SQLITE_DB_PATH || "./dev.sqlite",
  },
});
