import { chownSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { pool } from "../db/client.js";
import { exportLamps, importPreviews, restorePreviews } from "../previews.js";

/**
 * Vorschaubilder neu exportieren (Ablauf: scripts/previews-neu-export.sh). Auf dem Pi über deploy/previews.sh (liest
 * Instanz-Datei und STATE_DIR/env wie die API), lokal mit `pnpm --filter @lampdesigner/api previews <befehl>`.
 *
 *   export  --out <datei.json>          alle Lampen mit Parametern für apps/web/scripts/render-previews.mjs
 *   import  --dir <ordner> [--dry-run]  Bilder des Renderers übernehmen (sichert vorher alle bisherigen Bilder)
 *   restore --backup <ordner>           Sicherung eines Imports wiederherstellen
 */

const USAGE = "previews export --out <datei.json> | import --dir <ordner> [--dry-run] | restore --backup <ordner>";

/** Unter sudo gehört die Ausgabe dem aufrufenden Nutzer, damit er sie ohne root kopieren kann. */
function handOver(file: string): void {
  const uid = Number(process.env.SUDO_UID);
  const gid = Number(process.env.SUDO_GID);
  if (Number.isInteger(uid) && Number.isInteger(gid) && process.getuid?.() === 0) chownSync(file, uid, gid);
}

const log = (line: string) => console.log(line);

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: { out: { type: "string" }, dir: { type: "string" }, backup: { type: "string" }, "dry-run": { type: "boolean" } },
  });
  if (command === "export" && values.out) {
    const lamps = await exportLamps();
    const file = resolve(values.out);
    writeFileSync(file, `${JSON.stringify({ exported_at: new Date().toISOString(), lamps }, null, 2)}\n`, { mode: 0o600 });
    handOver(file);
    log(`${lamps.length} Lampen -> ${file}`);
  } else if (command === "import" && values.dir) {
    const report = await importPreviews(resolve(values.dir), { dryRun: values["dry-run"] === true, log });
    if (report.backupDir) log(`Sicherung: ${report.backupDir} (zurück: previews restore --backup ${report.backupDir})`);
  } else if (command === "restore" && values.backup) {
    await restorePreviews(resolve(values.backup), log);
  } else {
    console.error(USAGE);
    process.exitCode = 2;
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
