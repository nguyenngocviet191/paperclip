export {
  createDb,
  ensurePostgresDatabase,
  inspectMigrations,
  applyPendingMigrations,
  reconcilePendingMigrationHistory,
  type MigrationState,
  type MigrationHistoryReconcileResult,
  migratePostgresIfEmpty,
  type MigrationBootstrapResult,
  type Db,
  createDatabaseAdapter,
} from "./client.js";
export { PostgresAdapter } from "./adapters/postgres.js";
export { SqliteAdapter } from "./adapters/sqlite.js";
export type { DatabaseAdapter, MigrationState as AdapterMigrationState, ResolvedDatabaseTarget } from "./adapters/base.js";
export {
  runDatabaseBackup,
  runDatabaseRestore,
  formatDatabaseBackupResult,
  type RunDatabaseBackupOptions,
  type RunDatabaseBackupResult,
  type RunDatabaseRestoreOptions,
} from "./backup-lib.js";
export * from "./schema/index.js";
