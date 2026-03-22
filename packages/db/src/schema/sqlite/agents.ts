/**
 * SQLite schema for agents table
 */

import {
  type AnySQLiteColumn,
  sqliteTable,
  text,
  integer,
  index,
} from "drizzle-orm/sqlite-core";
import { companies } from "./companies.js";

function textJson() {
  return text("json").$type<Record<string, unknown>>();
}

export const agents = sqliteTable(
  "agents",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").notNull().references(() => companies.id),
    name: text("name").notNull(),
    role: text("role").notNull().default("general"),
    title: text("title"),
    icon: text("icon"),
    status: text("status").notNull().default("idle"),
    reportsTo: text("reports_to").references((): AnySQLiteColumn => agents.id),
    capabilities: text("capabilities"),
    adapterType: text("adapter_type").notNull().default("process"),
    adapterConfig: text("adapter_config").notNull().default("{}"),
    runtimeConfig: text("runtime_config").notNull().default("{}"),
    budgetMonthlyCents: integer("budget_monthly_cents").notNull().default(0),
    spentMonthlyCents: integer("spent_monthly_cents").notNull().default(0),
    permissions: text("permissions").notNull().default("{}"),
    lastHeartbeatAt: integer("last_heartbeat_at", { mode: "timestamp_ms" }),
    metadata: text("metadata"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (table) => ({
    companyStatusIdx: index("agents_company_status_idx").on(table.companyId, table.status),
    companyReportsToIdx: index("agents_company_reports_to_idx").on(table.companyId, table.reportsTo),
  }),
);
