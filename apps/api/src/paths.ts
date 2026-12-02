import { resolve } from "node:path";

/**
 * Pfade ohne Seiteneffekte (auch für das Code-Modul von veit-db-migrate, das keine Konfiguration laden darf).
 * Aus src/ (tsx) und dist/ (node) gleichermaßen: apps/api/<src|dist>/paths → Repo-Wurzel.
 */
export const ROOT = resolve(import.meta.dirname, "../../..");

/** Seed des Altbestands (im Release-Archiv enthalten). */
export const SEED_DIR = resolve(ROOT, "apps/api/seed");

/** Zustand der Instanz: auf dem Host STATE_DIR, lokal der Repo-Ordner storage/. */
export function storageDir(): string {
  const state = process.env.STATE_DIR?.trim();
  return process.env.STORAGE_DIR?.trim() || (state ? resolve(state, "storage") : resolve(ROOT, "storage"));
}

/** Vorschaubilder der Lampen: <storage>/previews/<datei>. */
export function previewDir(): string {
  return resolve(storageDir(), "previews");
}

/** Erstes Admin-Passwort: STATE_DIR/keys/admin-initial-password (oder ADMIN_INITIAL_PASSWORD_FILE). */
export function adminPasswordFile(): string | null {
  const explicit = process.env.ADMIN_INITIAL_PASSWORD_FILE?.trim();
  if (explicit) return resolve(explicit);
  const state = process.env.STATE_DIR?.trim();
  return state ? resolve(state, "keys", "admin-initial-password") : null;
}
