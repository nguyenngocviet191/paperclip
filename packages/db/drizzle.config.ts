import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit configuration for PostgreSQL
 * Use this config for PostgreSQL migration generation
 * Run with: pnpm generate:pg
 */
export default defineConfig({
  schema: "./dist/schema/*.js",
  out: "./src/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "postgres://localhost:5432/paperclip",
  },
});
