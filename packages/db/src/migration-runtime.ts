import { existsSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ensurePostgresDatabase } from "./client.js";
import { resolveDatabaseTarget } from "./runtime-config.js";

type EmbeddedPostgresInstance = {
  initialise(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
};

type EmbeddedPostgresCtor = new (opts: {
  databaseDir: string;
  user: string;
  password: string;
  port: number;
  persistent: boolean;
  initdbFlags?: string[];
  onLog?: (message: unknown) => void;
  onError?: (message: unknown) => void;
}) => EmbeddedPostgresInstance;

export type MigrationConnection = {
  connectionString: string;
  source: string;
  stop: () => Promise<void>;
  mode: "postgres" | "embedded-postgres" | "sqlite";
};

function readRunningPostmasterPid(postmasterPidFile: string): number | null {
  if (!existsSync(postmasterPidFile)) return null;
  try {
    const pid = Number(readFileSync(postmasterPidFile, "utf8").split("\n")[0]?.trim());
    if (!Number.isInteger(pid) || pid <= 0) return null;
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

function readPidFilePort(postmasterPidFile: string): number | null {
  if (!existsSync(postmasterPidFile)) return null;
  try {
    const lines = readFileSync(postmasterPidFile, "utf8").split("\n");
    const port = Number(lines[3]?.trim());
    return Number.isInteger(port) && port > 0 ? port : null;
  } catch {
    return null;
  }
}

async function loadEmbeddedPostgresCtor(): Promise<EmbeddedPostgresCtor> {
  const require = createRequire(import.meta.url);
  const resolveCandidates = [
    path.resolve(fileURLToPath(new URL("../..", import.meta.url))),
    path.resolve(fileURLToPath(new URL("../../../server", import.meta.url))),
    path.resolve(fileURLToPath(new URL("../../../cli", import.meta.url))),
    path.resolve(fileURLToPath(new URL("../../../", import.meta.url))),
    process.cwd(),
  ];

  try {
    const resolvedModulePath = require.resolve("embedded-postgres", { paths: resolveCandidates });
    console.error(`[db] loading embedded-postgres from ${resolvedModulePath}`);
    const mod = await import(pathToFileURL(resolvedModulePath).href);
    return mod.default as EmbeddedPostgresCtor;
  } catch (error) {
    console.error("[db] loadEmbeddedPostgresCtor failed:", error);
    throw new Error(
      `Embedded PostgreSQL support requires dependency \`embedded-postgres\`. Reinstall dependencies and try again. (Original error: ${error})`,
    );
  }
}

async function ensureEmbeddedPostgresConnection(
  dataDir: string,
  preferredPort: number,
): Promise<MigrationConnection> {
  const EmbeddedPostgres = await loadEmbeddedPostgresCtor();
  const startupLogBuffer: string[] = [];
  const STARTUP_LOG_LIMIT = 80;
  const appendStartupLog = (message: unknown) => {
    const text =
      typeof message === "string"
        ? message
        : message instanceof Error
          ? message.message
          : String(message ?? "");
    for (const lineRaw of text.split(/\r?\n/)) {
      const line = lineRaw.trim();
      if (!line) continue;
      startupLogBuffer.push(line);
      if (startupLogBuffer.length > STARTUP_LOG_LIMIT) {
        startupLogBuffer.splice(0, startupLogBuffer.length - STARTUP_LOG_LIMIT);
      }
    }
  };
  const formatStartupFailure = (phase: "initialise" | "start", error: unknown): Error => {
    const message =
      error instanceof Error ? error.message : typeof error === "string" ? error : String(error);
    const logSummary =
      startupLogBuffer.length > 0 ? ` Recent embedded-postgres logs: ${startupLogBuffer.join(" | ")}` : "";
    return new Error(`Embedded PostgreSQL failed during ${phase}: ${message}.${logSummary}`);
  };
  const postmasterPidFile = path.resolve(dataDir, "postmaster.pid");
  const runningPid = readRunningPostmasterPid(postmasterPidFile);
  const runningPort = readPidFilePort(postmasterPidFile);

  if (runningPid) {
    const port = runningPort ?? preferredPort;
    const adminConnectionString = `postgres://paperclip:paperclip@127.0.0.1:${port}/postgres`;
    await ensurePostgresDatabase(adminConnectionString, "paperclip");
    return {
      connectionString: `postgres://paperclip:paperclip@127.0.0.1:${port}/paperclip`,
      source: `embedded-postgres@${port}`,
      stop: async () => {},
      mode: "embedded-postgres",
    };
  }

  const instance = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "paperclip",
    password: "paperclip",
    port: preferredPort,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: appendStartupLog,
    onError: appendStartupLog,
  });

  if (!existsSync(path.resolve(dataDir, "PG_VERSION"))) {
    try {
      await instance.initialise();
    } catch (error) {
      throw formatStartupFailure("initialise", error);
    }
  }
  if (existsSync(postmasterPidFile)) {
    rmSync(postmasterPidFile, { force: true });
  }
  try {
    await instance.start();
  } catch (error) {
    throw formatStartupFailure("start", error);
  }

  const adminConnectionString = `postgres://paperclip:paperclip@127.0.0.1:${preferredPort}/postgres`;
  await ensurePostgresDatabase(adminConnectionString, "paperclip");

  return {
    connectionString: `postgres://paperclip:paperclip@127.0.0.1:${preferredPort}/paperclip`,
    source: `embedded-postgres@${preferredPort}`,
    stop: async () => {
      await instance.stop();
    },
    mode: "embedded-postgres",
  };
}

export async function resolveMigrationConnection(): Promise<MigrationConnection> {
  const target = resolveDatabaseTarget();
  if (target.mode === "postgres") {
    return {
      connectionString: target.connectionString,
      source: target.source,
      stop: async () => {},
      mode: "postgres",
    };
  }

  if (target.mode === "sqlite") {
    return {
      connectionString: target.databaseFile,
      source: target.source,
      stop: async () => {},
      mode: "sqlite",
    };
  }

  return ensureEmbeddedPostgresConnection(target.dataDir, target.port);
}
