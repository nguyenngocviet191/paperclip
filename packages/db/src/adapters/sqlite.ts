/**
 * SQLite database adapter
 * Implements the DatabaseAdapter interface for SQLite
 */

import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle as drizzleSqlite } from "drizzle-orm/better-sqlite3";
import { migrate as migrateSqlite } from "drizzle-orm/better-sqlite3/migrator";
import Database from "better-sqlite3";
import type { DatabaseAdapter, MigrationState, BackupResult } from "./base.js";

const SQLITE_MIGRATIONS_FOLDER = fileURLToPath(new URL("../migrations/sqlite", import.meta.url));
const DRIZZLE_MIGRATIONS_TABLE = "__drizzle_migrations";

interface SqliteAdapterOptions {
  databaseFile: string;
}

export class SqliteAdapter implements DatabaseAdapter {
  readonly engine = "sqlite" as const;
  private db: Database.Database | null = null;
  private drizzleDb: ReturnType<typeof drizzleSqlite> | null = null;

  constructor(private options: SqliteAdapterOptions) {
    // Ensure parent directory exists
    const dir = path.dirname(this.options.databaseFile);
    if (!existsSync(dir)) {
      mkdir(dir, { recursive: true });
    }
  }

  createClient() {
    if (this.drizzleDb) {
      return this.drizzleDb;
    }

    this.db = new Database(this.options.databaseFile);
    // Enable WAL mode for better concurrency
    this.db.pragma("journal_mode = WAL");
    // Enable foreign keys
    this.db.pragma("foreign_keys = ON");

    this.drizzleDb = drizzleSqlite(this.db);
    return this.drizzleDb;
  }

  private ensureDb(): Database.Database {
    if (!this.db) {
      this.db = new Database(this.options.databaseFile);
      this.db.pragma("journal_mode = WAL");
      this.db.pragma("foreign_keys = ON");
    }
    return this.db;
  }

  async applyPendingMigrations(): Promise<void> {
    const state = await this.inspectMigrations();
    if (state.status === "upToDate") return;

    const db = this.createClient();
    await migrateSqlite(db, { migrationsFolder: SQLITE_MIGRATIONS_FOLDER });
  }

  async inspectMigrations(): Promise<MigrationState> {
    const db = this.ensureDb();

    // Get list of available migration files
    const availableMigrations = await this.listMigrationFiles();

    // Get list of tables
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as Array<{ name: string }>;
    const tableCount = tables.length;

    // Check if migration table exists
    const migrationTableExists = tables.some((t) => t.name === DRIZZLE_MIGRATIONS_TABLE);

    if (!migrationTableExists) {
      if (tableCount > 0) {
        return {
          status: "needsMigrations",
          tableCount,
          availableMigrations,
          appliedMigrations: [],
          pendingMigrations: availableMigrations,
          reason: "no-migration-journal-non-empty-db",
        };
      }

      return {
        status: "needsMigrations",
        tableCount,
        availableMigrations,
        appliedMigrations: [],
        pendingMigrations: availableMigrations,
        reason: "no-migration-journal-empty-db",
      };
    }

    // Get applied migrations
    const appliedMigrations = db
      .prepare(`SELECT hash FROM ${DRIZZLE_MIGRATIONS_TABLE} ORDER BY created_at`)
      .all() as Array<{ hash: string }>;

    const hashesToMigrationFiles = await this.mapHashesToMigrationFiles(availableMigrations);
    const appliedMigrationNames = appliedMigrations
      .map((row) => hashesToMigrationFiles.get(row.hash))
      .filter((name): name is string => Boolean(name));

    const pendingMigrations = availableMigrations.filter(
      (name) => !appliedMigrationNames.includes(name),
    );

    if (pendingMigrations.length === 0) {
      return {
        status: "upToDate",
        tableCount,
        availableMigrations,
        appliedMigrations: appliedMigrationNames,
      };
    }

    return {
      status: "needsMigrations",
      tableCount,
      availableMigrations,
      appliedMigrations: appliedMigrationNames,
      pendingMigrations,
      reason: "pending-migrations",
    };
  }

  private async listMigrationFiles(): Promise<string[]> {
    const migrationsPath = SQLITE_MIGRATIONS_FOLDER;
    try {
      const entries = await readdir(migrationsPath, { withFileTypes: true });
      return entries
        .filter((entry: import("fs").Dirent) => entry.isFile() && entry.name.endsWith(".sql"))
        .map((entry: import("fs").Dirent) => entry.name)
        .sort((a: string, b: string) => a.localeCompare(b));
    } catch {
      // If directory doesn't exist yet, return empty array
      return [];
    }
  }

  private async readMigrationFile(migrationFile: string): Promise<string> {
    const filePath = new URL(`../migrations/sqlite/${migrationFile}`, import.meta.url);
    return readFile(filePath, "utf8");
  }

  private async mapHashesToMigrationFiles(
    migrationFiles: string[],
  ): Promise<Map<string, string>> {
    const mapped = new Map<string, string>();

    await Promise.all(
      migrationFiles.map(async (migrationFile) => {
        const content = await this.readMigrationFile(migrationFile);
        const hash = createHash("sha256").update(content).digest("hex");
        mapped.set(hash, migrationFile);
      }),
    );

    return mapped;
  }

  tableExists(tableName: string): Promise<boolean> {
    const db = this.ensureDb();
    const row = db
      .prepare(
        "SELECT 1 AS exists FROM sqlite_master WHERE type='table' AND name = ? LIMIT 1",
      )
      .get(tableName) as { exists: number } | undefined;

    return Promise.resolve(!!row);
  }

  columnExists(tableName: string, columnName: string): Promise<boolean> {
    const db = this.ensureDb();
    const row = db
      .prepare(
        `SELECT 1 AS exists FROM pragma_table_info(?) WHERE name = ? LIMIT 1`,
      )
      .get(tableName, columnName) as { exists: number } | undefined;

    return Promise.resolve(!!row);
  }

  indexExists(indexName: string): Promise<boolean> {
    const db = this.ensureDb();
    const row = db
      .prepare(
        "SELECT 1 AS exists FROM sqlite_master WHERE type='index' AND name = ? LIMIT 1",
      )
      .get(indexName) as { exists: number } | undefined;

    return Promise.resolve(!!row);
  }

  constraintExists(constraintName: string): Promise<boolean> {
    const db = this.ensureDb();
    // SQLite doesn't have a separate constraint namespace like PostgreSQL
    // Constraints are stored in the SQL of the table definition
    const row = db
      .prepare(
        `SELECT 1 AS exists FROM sqlite_master WHERE type='table' AND sql LIKE ? LIMIT 1`,
      )
      .get(`%CONSTRAINT "${constraintName}"%`) as { exists: number } | undefined;

    return Promise.resolve(!!row);
  }

  async backup(destination: string): Promise<BackupResult> {
    const sourceFile = this.options.databaseFile;
    const destDir = path.dirname(destination);

    // Ensure destination directory exists
    if (!existsSync(destDir)) {
      await mkdir(destDir, { recursive: true });
    }

    // Copy the database file
    await copyFile(sourceFile, destination);

    // Get file stats
    const stats = await readFile(destination);

    return {
      path: destination,
      size: stats.length,
      timestamp: new Date(),
    };
  }

  async cleanup(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.drizzleDb = null;
    }
  }
}
