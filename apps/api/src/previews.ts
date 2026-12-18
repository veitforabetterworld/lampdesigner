import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { LampParams } from "@lampdesigner/lamp";
import { backupFolder, deleteObjectsAfterCommit, replaceSingleFile } from "@veit/file-storage";
import { pool } from "./db/client.js";
import { swapPreviewFile } from "./lamps.js";
import { previewDir, storageDir } from "./paths.js";
import { fileStorage, previewFileOfKey, previewImageMime, previewKey } from "./storage.js";

/**
 * Massen-Neuexport der Vorschaubilder (CLI: src/cli/previews.ts, Ablauf: docs in scripts/previews-neu-export.sh).
 *
 * 1. `exportLamps`: alle Lampen mit Parametern als JSON (Eingabe für apps/web/scripts/render-previews.mjs).
 * 2. Der Renderer erzeugt je Lampe ein Bild mit der Szene des Editors und eine manifest.json.
 * 3. `importPreviews`: sichert erst alle bisherigen Bilder samt Zuordnung (storage/preview-backups/<zeit>/, Ordner von
 *    `backupFolder` aus @veit/file-storage, Löschfrist nach docs/datenschutz-fristen.md des Frameworks), ersetzt
 *    dann die Bilder. Idempotent: gleiche Bytes werden übersprungen, ebenso Lampen, die seit dem Export geändert wurden
 *    (die haben beim Speichern im Editor schon ein neues Bild bekommen).
 * 4. `restorePreviews`: stellt die Zuordnung und die Dateien einer Sicherung wieder her.
 */

export type ExportedLamp = {
  id: string;
  name: string;
  visibility: string;
  hidden: boolean;
  params: LampParams;
  preview_file: string | null;
  updated_at: string;
};

/** Eintrag der manifest.json des Renderers. */
export type RenderedPreview = { id: string; file: string; updated_at: string; sha256?: string };

export type PreviewLog = (line: string) => void;

export type ImportReport = {
  backupDir: string | null;
  replaced: string[];
  unchanged: string[];
  skipped: Array<{ id: string; reason: string }>;
};

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

export async function exportLamps(): Promise<ExportedLamp[]> {
  const { rows } = await pool.query<{
    id: string;
    name: string;
    visibility: string;
    hidden_at: Date | null;
    params: LampParams;
    preview_file: string | null;
    updated_at: Date;
  }>("SELECT id::text, name, visibility, hidden_at, params, preview_file, updated_at FROM lamps ORDER BY created_at, id");
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    visibility: row.visibility,
    hidden: row.hidden_at !== null,
    params: row.params,
    preview_file: row.preview_file,
    updated_at: row.updated_at.toISOString(),
  }));
}

/** Sichert alle Bilder und die Zuordnung Lampe → Datei; gibt den Ordner der Sicherung zurück. */
export async function backupPreviews(log: PreviewLog): Promise<string> {
  const dir = await backupFolder(storageDir(), "preview");
  mkdirSync(join(dir, "files"), { recursive: true });
  const { rows } = await pool.query<{ id: string; preview_file: string | null }>(
    "SELECT id::text, preview_file FROM lamps ORDER BY created_at, id",
  );
  let copied = 0;
  for (const row of rows) {
    if (!row.preview_file) continue;
    const source = join(previewDir(), row.preview_file);
    if (!existsSync(source)) {
      log(`sicherung: Datei fehlt ${row.preview_file} (${row.id})`);
      continue;
    }
    copyFileSync(source, join(dir, "files", row.preview_file));
    copied += 1;
  }
  writeFileSync(join(dir, "mapping.json"), `${JSON.stringify({ created_at: new Date().toISOString(), lamps: rows }, null, 2)}\n`);
  log(`sicherung: ${dir} (${rows.length} Lampen, ${copied} Bilder)`);
  return dir;
}

/** Ersetzt die Vorschaubilder aus `sourceDir` (manifest.json + Bilder des Renderers). */
export async function importPreviews(sourceDir: string, options: { dryRun?: boolean; log: PreviewLog }): Promise<ImportReport> {
  const manifestFile = join(sourceDir, "manifest.json");
  if (!existsSync(manifestFile)) throw new Error(`manifest.json fehlt in ${sourceDir}`);
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as { previews: RenderedPreview[] };
  const report: ImportReport = { backupDir: null, replaced: [], unchanged: [], skipped: [] };
  let log = options.log;
  if (!options.dryRun) {
    report.backupDir = await backupPreviews(log);
    const logFile = join(report.backupDir, "import.log");
    const outer = log;
    log = (line) => {
      outer(line);
      appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
    };
    log(`import aus ${resolve(sourceDir)}`);
  }
  const skip = (id: string, reason: string) => {
    report.skipped.push({ id, reason });
    log(`übersprungen ${id}: ${reason}`);
  };
  const dir = previewDir();
  mkdirSync(dir, { recursive: true });
  for (const entry of manifest.previews) {
    const { rows } = await pool.query<{ preview_file: string | null; updated_at: Date }>(
      "SELECT preview_file, updated_at FROM lamps WHERE id::text = $1",
      [entry.id],
    );
    const row = rows[0];
    if (!row) {
      skip(entry.id, "Lampe gibt es nicht mehr");
      continue;
    }
    if (row.updated_at.toISOString() !== new Date(entry.updated_at).toISOString()) {
      skip(entry.id, "seit dem Export geändert");
      continue;
    }
    const imageFile = join(sourceDir, entry.file);
    if (!existsSync(imageFile)) {
      skip(entry.id, `Bild fehlt (${entry.file})`);
      continue;
    }
    const image = readFileSync(imageFile);
    const mime = previewImageMime(image);
    if (!mime) {
      skip(entry.id, "kein PNG/JPEG/WebP");
      continue;
    }
    const current = row.preview_file ? join(dir, row.preview_file) : null;
    if (current && existsSync(current) && sha256(readFileSync(current)) === sha256(image)) {
      report.unchanged.push(entry.id);
      continue;
    }
    if (options.dryRun) {
      report.replaced.push(entry.id);
      log(`würde ersetzen ${entry.id}: ${row.preview_file ?? "(kein Bild)"} -> neues ${mime}`);
      continue;
    }
    // updated_at bleibt: die Lampe selbst ist unverändert; die URL-Version enthält den neuen Dateinamen.
    const { key } = await replaceSingleFile(
      fileStorage(),
      image,
      mime,
      async (newKey) => {
        const old = await swapPreviewFile(entry.id, previewFileOfKey(newKey), { touch: false });
        return old ? previewKey(old) : null;
      },
      { prefix: "previews" },
    );
    const file = previewFileOfKey(key);
    report.replaced.push(entry.id);
    log(`ersetzt ${entry.id}: ${row.preview_file ?? "(kein Bild)"} -> ${file}`);
  }
  log(`fertig: ${report.replaced.length} ersetzt, ${report.unchanged.length} unverändert, ${report.skipped.length} übersprungen`);
  return report;
}

/** Stellt eine Sicherung von backupPreviews wieder her (Dateien und Zuordnung); neuere Lampen bleiben unberührt. */
export async function restorePreviews(backupDir: string, log: PreviewLog): Promise<number> {
  const mapping = JSON.parse(readFileSync(join(backupDir, "mapping.json"), "utf8")) as {
    lamps: Array<{ id: string; preview_file: string | null }>;
  };
  const dir = previewDir();
  mkdirSync(dir, { recursive: true });
  let restored = 0;
  for (const entry of mapping.lamps) {
    const { rows } = await pool.query<{ preview_file: string | null }>("SELECT preview_file FROM lamps WHERE id::text = $1", [entry.id]);
    const row = rows[0];
    if (!row || row.preview_file === entry.preview_file) continue;
    if (entry.preview_file) {
      const saved = join(backupDir, "files", entry.preview_file);
      if (!existsSync(saved)) {
        log(`wiederherstellen: Datei fehlt in der Sicherung ${entry.preview_file} (${entry.id})`);
        continue;
      }
      copyFileSync(saved, join(dir, entry.preview_file));
    }
    await pool.query("UPDATE lamps SET preview_file = $2 WHERE id::text = $1", [entry.id, entry.preview_file]);
    if (row.preview_file) await deleteObjectsAfterCommit(fileStorage(), [previewKey(row.preview_file)]);
    restored += 1;
    log(`wiederhergestellt ${entry.id}: ${row.preview_file ?? "(kein Bild)"} -> ${entry.preview_file ?? "(kein Bild)"}`);
  }
  log(`fertig: ${restored} wiederhergestellt`);
  return restored;
}
