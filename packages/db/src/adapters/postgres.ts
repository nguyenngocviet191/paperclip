/**
 * PostgreSQL database adapter
 * Wraps the existing PostgreSQL implementation to conform to the DatabaseAdapter interface
 */

import { createHash } from "node:crypto";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import type { DatabaseAdapter, MigrationState, BackupResult } from "./base.js";

const MIGRATIONS_FOLDER = fileURLToPath(new URL("../migrations", import.meta.url));
const DRIZZLE_MIGRATIONS_TABLE = "__drizzle_migrations";
const MIGRATIONS_JOURNAL_JSON = fileURLToPath(new URL("../migrations/meta/_journal.json", import.meta.url));

interface PostgresAdapterOptions {
  connectionString: string;
}

export class PostgresAdapter implements DatabaseAdapter {
  readonly engine = "postgres" as const;
  private sql: ReturnType<typeof postgres> | null = null;
  private drizzleDb: ReturnType<typeof drizzlePg> | null = null;

  constructor(private options: PostgresAdapterOptions) {}

  private ensureSql() {
    if (!this.sql) {
      this.sql = postgres(this.options.connectionString, { max: 1, onnotice: () => {} });
    }
    return this.sql;
  }

  createClient() {
    if (this.drizzleDb) {
      return this.drizzleDb;
    }

    const sql = this.ensureSql();
    this.drizzleDb = drizzlePg(sql);
    return this.drizzleDb;
  }

  async applyPendingMigrations(): Promise<void> {
    const db = this.createClient();
    await migratePg(db, { migrationsFolder: MIGRATIONS_FOLDER });
  }

  async inspectMigrations(): Promise<MigrationState> {
    const sql = this.ensureSql();

    try {
      const availableMigrations = await this.listMigrationFiles();
      const tableCountResult = await sql<{ count: number }[]>`
        select count(*)::int as count
        from information_schema.tables
        where table_schema = 'public'
          and table_type = 'BASE TABLE'
      `;
      const tableCount = tableCountResult[0]?.count ?? 0;

      const migrationTableSchema = await this.discoverMigrationTableSchema();
      if (!migrationTableSchema) {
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

      const appliedMigrations = await this.loadAppliedMigrations(sql, migrationTableSchema, availableMigrations);
      const pendingMigrations = availableMigrations.filter((name) => !appliedMigrations.includes(name));

      if (pendingMigrations.length === 0) {
        return {
          status: "upToDate",
          tableCount,
          availableMigrations,
          appliedMigrations,
        };
      }

      return {
        status: "needsMigrations",
        tableCount,
        availableMigrations,
        appliedMigrations,
        pendingMigrations,
        reason: "pending-migrations",
      };
    } finally {
      // Don't close the connection here as it's managed by the adapter lifecycle
    }
  }

  private async listMigrationFiles(): Promise<string[]> {
    const entries = await readdir(MIGRATIONS_FOLDER, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  }

  private async discoverMigrationTableSchema(): Promise<string | null> {
    const sql = this.ensureSql();
    const rows = await sql<{ schemaName: string }[]>`
      SELECT n.nspname AS "schemaName"
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relname = ${DRIZZLE_MIGRATIONS_TABLE} AND c.relkind = 'r'
    `;

    if (rows.length === 0) return null;

    const drizzleSchema = rows.find(({ schemaName }) => schemaName === "drizzle");
    if (drizzleSchema) return drizzleSchema.schemaName;

    const publicSchema = rows.find(({ schemaName }) => schemaName === "public");
    if (publicSchema) return publicSchema.schemaName;

    return rows[0]?.schemaName ?? null;
  }

  private async loadAppliedMigrations(
    sql: ReturnType<typeof postgres>,
    migrationTableSchema: string,
    availableMigrations: string[],
  ): Promise<string[]> {
    const rows = await sql<{ name: string }[]>`
      SELECT name FROM ${sql(migrationTableSchema)}.${sql(DRIZZLE_MIGRATIONS_TABLE)} ORDER BY id
    `;
    return rows.map((row: { name: string }) => row.name).filter((name: string): name is string => Boolean(name));
  }

  async ensureDatabase(databaseName: string): Promise<"created" | "exists"> {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(databaseName)) {
      throw new Error(`Unsafe database name: ${databaseName}`);
    }

    const sql = this.ensureSql();
    try {
      const existing = await sql<{ one: number }[]>`
        select 1 as one from pg_database where datname = ${databaseName} limit 1
      `;
      if (existing.length > 0) return "exists";

      await sql.unsafe(`create database "${databaseName}" encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0`);
      return "created";
    } finally {
      // Don't close here
    }
  }

  tableExists(tableName: string): Promise<boolean> {
    const sql = this.ensureSql();
    return sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = ${tableName}
      ) AS exists
    `.then((rows) => rows[0]?.exists ?? false);
  }

  columnExists(tableName: string, columnName: string): Promise<boolean> {
    const sql = this.ensureSql();
    return sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = ${tableName}
          AND column_name = ${columnName}
      ) AS exists
    `.then((rows) => rows[0]?.exists ?? false);
  }

  indexExists(indexName: string): Promise<boolean> {
    const sql = this.ensureSql();
    return sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'i'
          AND c.relname = ${indexName}
      ) AS exists
    `.then((rows) => rows[0]?.exists ?? false);
  }

  constraintExists(constraintName: string): Promise<boolean> {
    const sql = this.ensureSql();
    return sql<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_namespace n ON n.oid = c.connamespace
        WHERE n.nspname = 'public'
          AND c.conname = ${constraintName}
      ) AS exists
    `.then((rows) => rows[0]?.exists ?? false);
  }

  async cleanup(): Promise<void> {
    if (this.sql) {
      await this.sql.end();
      this.sql = null;
      this.drizzleDb = null;
    }
  }
}
