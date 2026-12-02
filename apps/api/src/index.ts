import { listen } from "@veit/node-server";
import { ensureAccountSecrets } from "./accounts.js";
import { createApp } from "./app.js";
import { pool } from "./db/client.js";
import { pendingMigrations } from "./db/migrate.js";
import { env } from "./env.js";
import { smtpSettings } from "./mail.js";
import { credentialsKey } from "./secrets.js";

/** API des Lampdesigners hinter nginx (/api/ → hier, ohne Präfix). Migriert wird vorher (release.sh, MIGRATE_CMD). */

const pending = await pendingMigrations();
if (pending.length) {
  throw new Error(`Datenbank nicht migriert (${pending.join(", ")}): pnpm --filter @lampdesigner/api db:migrate`);
}
credentialsKey();
await ensureAccountSecrets();
if (!(await smtpSettings())) console.warn("Kein SMTP (STATE_DIR/env oder Adminbereich): Konten werden ohne Mail bestätigt.");

const app = await createApp();
await listen(app, { port: env.port, host: env.host });
console.log(`lampdesigner-api hört auf http://${env.host}:${env.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void app.close().finally(() => pool.end());
  });
}
