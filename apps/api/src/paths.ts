import { resolve } from "node:path";
import { resolveStorageRoot } from "@veit/file-storage";

/**
 * Pfade ohne Seiteneffekte (auch für das Code-Modul von veit-db-migrate, das keine Konfiguration laden darf).
 * Aus src/ (tsx) und dist/ (node) gleichermaßen: apps/api/<src|dist>/paths → Repo-Wurzel.
 */
export const ROOT = resolve(import.meta.dirname, "../../..");

/** Seed des Altbestands (im Release-Archiv enthalten). */
export const SEED_DIR = resolve(ROOT, "apps/api/seed");

/**
 * Wurzel des Dateispeichers (@veit/file-storage): `STORAGE_DIR` (ältere Einstellung, gilt weiter), sonst
 * `STORAGE_LOCAL_ROOT`, sonst `STATE_DIR/storage` (Host), sonst der Repo-Ordner storage/.
 */
export function storageDir(): string {
  const legacy = process.env.STORAGE_DIR?.trim();
  return legacy ? resolve(legacy) : resolveStorageRoot(resolve(ROOT, "storage"));
}

/** Vorschaubilder der Lampen: <storage>/previews/<datei>, Schlüssel im Speicher `previews/<datei>`. */
export function previewDir(): string {
  return resolve(storageDir(), "previews");
}
