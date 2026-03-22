/**
 * Base database adapter interface
 * All database adapters must implement this interface
 */

export type DatabaseEngine = "postgres" | "sqlite" | "embedded-postgres";

export interface DatabaseAdapter {
  /**
   * The engine type for this adapter
   */
  readonly engine: DatabaseEngine;

  /**
   * Creates a database client connection
   */
  createClient(): unknown;

  /**
   * Applies pending migrations for this database engine
   */
  applyPendingMigrations(): Promise<void>;

  /**
   * Gets the current migration state
   */
  inspectMigrations(): Promise<MigrationState>;

  /**
   * Creates the database if it doesn't exist (PostgreSQL only)
   * For SQLite, this is a no-op since the file is created automatically
   */
  ensureDatabase?(databaseName: string): Promise<"created" | "exists">;

  /**
   * Checks if a table exists in the database
   */
  tableExists(tableName: string): Promise<boolean>;

  /**
   * Checks if a column exists in a table
   */
  columnExists(tableName: string, columnName: string): Promise<boolean>;

  /**
   * Checks if an index exists
   */
  indexExists(indexName: string): Promise<boolean>;

  /**
   * Checks if a constraint exists
   */
  constraintExists(constraintName: string): Promise<boolean>;

  /**
   * Performs a database backup
   */
  backup?(destination: string): Promise<BackupResult>;

  /**
   * Restores a database from a backup
   */
  restore?(source: string): Promise<void>;

  /**
   * Cleans up resources (closes connections, etc.)
   */
  cleanup?(): Promise<void>;
}

export type MigrationState =
  | { status: "upToDate"; tableCount: number; availableMigrations: string[]; appliedMigrations: string[] }
  | {
      status: "needsMigrations";
      tableCount: number;
      availableMigrations: string[];
      appliedMigrations: string[];
      pendingMigrations: string[];
      reason: "no-migration-journal-empty-db" | "no-migration-journal-non-empty-db" | "pending-migrations";
    };

export type BackupResult = {
  path: string;
  size: number;
  timestamp: Date;
};

export type ResolvedDatabaseTarget =
  | {
      mode: "postgres";
      connectionString: string;
      source: "DATABASE_URL" | "paperclip-env" | "config.database.connectionString";
      configPath: string;
      envPath: string;
    }
  | {
      mode: "embedded-postgres";
      dataDir: string;
      port: number;
      source: `embedded-postgres@${number}`;
      configPath: string;
      envPath: string;
    }
  | {
      mode: "sqlite";
      databaseFile: string;
      source: "config.database.engine" | "default";
      configPath: string;
      envPath: string;
    };

export type DbClient = any; // Will be typed more specifically based on the adapter
