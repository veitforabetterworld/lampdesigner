import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { lampParamsSchema, type LampParams } from "@lampdesigner/lamp";
import { AUTH_SCHEMA_SQL } from "@veit/auth-server/pg";
import type { CodeMigration, CodeMigrationContext, PrepareStep } from "@veit/db/migrate";
import { adminPasswordFile, previewDir, SEED_DIR } from "../paths.js";

/**
 * Code-Modul für veit-db-migrate (deploy/release.conf, MIGRATE_CMD; lokal `pnpm --filter @lampdesigner/api db:migrate`).
 * Lädt keine Konfiguration und öffnet keine Verbindung; der Runner bringt seine eigene mit. release.sh ruft es mit
 * der Instanz-Datei und STATE_DIR/env in der Umgebung auf (ADMIN_EMAIL, STATE_DIR).
 *
 * Reihenfolge eines Laufs:
 *   1. prepareSteps: das Schema von @veit/auth-server (users, Sitzungen, …), jedes Mal und zuerst, weil die Tabellen
 *      von lampdesigner darauf verweisen.
 *   2. SQL aus apps/api/drizzle (drizzle-kit generate aus src/db/schema.ts).
 *   3. codeMigrations: Datenumstellungen in TypeScript, je einmal, verbucht in veit_code_migrations.
 */

export const prepareSteps: PrepareStep[] = [
  { name: "auth-server", run: async ({ client }) => void (await client.query(AUTH_SCHEMA_SQL)) },
];

type SeedLamp = {
  legacyId: string;
  name: string;
  createdAt: string;
  params: LampParams;
  ratings: Array<{ stars: number; at: string }>;
  preview: string | null;
};

/**
 * Konto, dem der Altbestand gehört. Gibt es noch keinen Nutzer, wird der erste angelegt: E-Mail aus ADMIN_EMAIL,
 * Passwort aus STATE_DIR/keys/admin-initial-password, Admin, Adresse bestätigt. Sonst das Konto mit ADMIN_EMAIL, dann
 * der erste Admin, dann der erste Nutzer.
 */
async function ensureOwner({ client, log }: CodeMigrationContext): Promise<string> {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const count = Number((await client.query("SELECT count(*)::int AS n FROM users")).rows[0]?.n ?? 0);
  if (count === 0) {
    const file = adminPasswordFile();
    if (!email || !file || !existsSync(file)) {
      throw new Error(
        "Erster Nutzer: ADMIN_EMAIL (STATE_DIR/env) und STATE_DIR/keys/admin-initial-password (bzw. ADMIN_INITIAL_PASSWORD_FILE) fehlen",
      );
    }
    const password = readFileSync(file, "utf8").replace(/\r?\n$/, "");
    if (password.length < 8) throw new Error(`Erster Nutzer: Passwort in ${file} ist zu kurz`);
    const hash = await bcrypt.hash(password, 12);
    const row = await client.query(
      `INSERT INTO users (email, first_name, last_name, password_hash, email_verified_at, is_admin)
       VALUES ($1, $2, $3, $4, NOW(), true) RETURNING id::text AS id`,
      [email, process.env.ADMIN_FIRST_NAME?.trim() || "Admin", process.env.ADMIN_LAST_NAME?.trim() || "Lampdesigner", hash],
    );
    log(`Erster Nutzer angelegt (Admin, ${email})`);
    return String(row.rows[0].id);
  }
  const byEmail = email ? await client.query("SELECT id::text AS id FROM users WHERE lower(email) = $1", [email]) : { rows: [] };
  if (byEmail.rows[0]) return String(byEmail.rows[0].id);
  const admin = await client.query("SELECT id::text AS id FROM users WHERE is_admin ORDER BY id LIMIT 1");
  if (admin.rows[0]) return String(admin.rows[0].id);
  const first = await client.query("SELECT id::text AS id FROM users ORDER BY id LIMIT 1");
  return String(first.rows[0].id);
}

/** Die Lampen des alten PHP-Lampdesigners (apps/api/seed) als öffentliche Lampen des Admins. Idempotent. */
export async function importLegacyLamps(ctx: CodeMigrationContext, seedDir = SEED_DIR): Promise<number> {
  const { client, log } = ctx;
  const file = join(seedDir, "legacy-lamps.json");
  const lamps = JSON.parse(readFileSync(file, "utf8")) as SeedLamp[];
  const owner = await ensureOwner(ctx);
  const previews = previewDir();
  mkdirSync(previews, { recursive: true });
  let added = 0;
  for (const lamp of lamps) {
    const params = lampParamsSchema.parse(lamp.params);
    const inserted = await client.query(
      `INSERT INTO lamps (user_id, name, params, visibility, legacy_id, created_at, updated_at)
       VALUES ($1, $2, $3::jsonb, 'public', $4, $5, $5)
       ON CONFLICT (legacy_id) DO NOTHING RETURNING id::text AS id`,
      [owner, lamp.name.slice(0, 80), JSON.stringify(params), lamp.legacyId, lamp.createdAt],
    );
    const id = inserted.rows[0]?.id as string | undefined;
    if (!id) continue;
    added++;
    for (const rating of lamp.ratings) {
      await client.query(
        "INSERT INTO lamp_ratings (lamp_id, user_id, stars, created_at, updated_at) VALUES ($1, NULL, $2, $3, $3)",
        [id, rating.stars, rating.at],
      );
    }
    if (lamp.preview && existsSync(join(seedDir, "previews", lamp.preview))) {
      const name = `${id}.jpg`;
      copyFileSync(join(seedDir, "previews", lamp.preview), join(previews, name));
      await client.query("UPDATE lamps SET preview_file = $2 WHERE id = $1", [id, name]);
    }
  }
  log(`Altbestand: ${added} von ${lamps.length} Lampen übernommen`);
  return added;
}

export const codeMigrations: CodeMigration[] = [
  { name: "0001_admin_and_legacy_lamps", run: async (ctx) => void (await importLegacyLamps(ctx)) },
];
