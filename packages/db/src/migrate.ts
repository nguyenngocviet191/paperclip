import { createDatabaseAdapter } from "./client.js";
import { resolveMigrationConnection } from "./migration-runtime.js";

async function main(): Promise<void> {
  const resolved = await resolveMigrationConnection();

  console.log(`Migrating database via ${resolved.source} (mode: ${resolved.mode})`);

  try {
    // Use the adapter pattern for new SQLite mode
    if (resolved.mode === "sqlite") {
      const adapter = createDatabaseAdapter();
      const before = await adapter.inspectMigrations();

      if (before.status === "upToDate") {
        console.log("No pending migrations");
        return;
      }

      console.log(`Applying ${before.pendingMigrations.length} pending migration(s)...`);
      await adapter.applyPendingMigrations();

      const after = await adapter.inspectMigrations();
      if (after.status !== "upToDate") {
        throw new Error(`Migrations incomplete: ${after.pendingMigrations.join(", ")}`);
      }
      console.log("Migrations complete");
    } else {
      // Use the legacy migration path for PostgreSQL
      const { applyPendingMigrations, inspectMigrations } = await import("./client.js");

      const before = await inspectMigrations(resolved.connectionString);
      if (before.status === "upToDate") {
        console.log("No pending migrations");
        return;
      }

      console.log(`Applying ${before.pendingMigrations.length} pending migration(s)...`);
      await applyPendingMigrations(resolved.connectionString);

      const after = await inspectMigrations(resolved.connectionString);
      if (after.status !== "upToDate") {
        throw new Error(`Migrations incomplete: ${after.pendingMigrations.join(", ")}`);
      }
      console.log("Migrations complete");
    }
  } finally {
    await resolved.stop();
  }
}

await main();
