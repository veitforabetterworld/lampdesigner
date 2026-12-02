import { resolve } from "node:path";
import { runMigrationsWithPool, type MigrationResult, type RunMigrationsOptions } from "@veit/db/migrate";
import { ROOT } from "../paths.js";
import { pool } from "./client.js";
import { codeMigrations, prepareSteps } from "./migrations.js";

/**
 * Dieselben Migrationen wie `veit-db-migrate` beim Deploy (deploy/release.conf), aus dem Prozess heraus: für Tests und
 * für die Startprüfung der API. Die API selbst migriert nie; sie startet nicht, solange etwas offen ist.
 */

export const MIGRATIONS_FOLDER = resolve(ROOT, "apps/api/drizzle");

const options = (log: RunMigrationsOptions["log"]): Omit<RunMigrationsOptions, "client" | "pool"> => ({
  migrationsFolder: MIGRATIONS_FOLDER,
  prepare: prepareSteps,
  codeMigrations,
  log,
});

/** Spielt ein, was fehlt (Tests, lokale Entwicklung). */
export async function migrate(log: RunMigrationsOptions["log"] = () => {}): Promise<MigrationResult> {
  return runMigrationsWithPool(pool, options(log));
}

/** Offene SQL- und Code-Migrationen (Trockenlauf); die API startet nur ohne. */
export async function pendingMigrations(): Promise<string[]> {
  const result = await runMigrationsWithPool(pool, { ...options(() => {}), dryRun: true });
  return [...result.sql, ...result.code];
}
