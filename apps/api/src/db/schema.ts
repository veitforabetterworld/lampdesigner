import { sql } from "drizzle-orm";
import { check, foreignKey, index, jsonb, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { LampParams } from "@lampdesigner/lamp";
import { bigintText } from "./columns.js";
import { users } from "./framework-tables.js";

/**
 * Tabellen von lampdesigner (drizzle). Änderungen hier, dann `pnpm --filter @lampdesigner/api db:generate`; die
 * erzeugte Migration landet in apps/api/drizzle und läuft beim Deploy über veit-db-migrate.
 */

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Einstellungen als Schlüssel/Wert (@veit/app-settings): SMTP (Rückfall), Freischaltung per Mail, interne Schlüssel. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

/**
 * Eine Lampe eines Kontos. `params` ist das geprüfte JSON aus @lampdesigner/lamp (lampParamsSchema). Öffentliche
 * Lampen stehen in der Galerie, solange ein Admin sie nicht ausgeblendet hat (`hidden_at`). `remix_of` merkt die
 * Vorlage eines Remix; der Name der Vorlage bleibt in `remix_of_name`, auch wenn sie später verschwindet.
 * `legacy_id` ist der Ordnername im alten PHP-Lampdesigner (Altbestand, Code-Migration legacy-lamps).
 */
export const lamps = pgTable(
  "lamps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: bigintText("user_id").notNull(),
    name: text("name").notNull(),
    params: jsonb("params").$type<LampParams>().notNull(),
    visibility: text("visibility").notNull().default("public"),
    hiddenAt: tz("hidden_at"),
    remixOf: uuid("remix_of"),
    remixOfName: text("remix_of_name"),
    legacyId: text("legacy_id"),
    /** Dateiname unter STATE_DIR/storage/previews, null = noch kein Bild. */
    previewFile: text("preview_file"),
    createdAt: tz("created_at").notNull().defaultNow(),
    updatedAt: tz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ name: "lamps_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }).onDelete("cascade"),
    foreignKey({ name: "lamps_remix_of_fkey", columns: [t.remixOf], foreignColumns: [t.id] }).onDelete("set null"),
    uniqueIndex("lamps_legacy_id_key").on(t.legacyId),
    index("lamps_user").on(t.userId, t.createdAt),
    index("lamps_gallery").on(t.visibility, t.createdAt),
    check("lamps_name_check", sql`length(name) >= 1 AND length(name) <= 80`),
    check("lamps_visibility_check", sql`visibility IN ('public', 'private')`),
  ],
);

/**
 * Bewertung (1–5 Sterne) einer öffentlichen Lampe, eine je Konto und Lampe. Bewertungen aus dem Altbestand haben kein
 * Konto (user_id null); in PostgreSQL sind NULL-Werte im eindeutigen Index verschieden.
 */
export const lampRatings = pgTable(
  "lamp_ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lampId: uuid("lamp_id").notNull(),
    userId: bigintText("user_id"),
    stars: smallint("stars").notNull(),
    createdAt: tz("created_at").notNull().defaultNow(),
    updatedAt: tz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({ name: "lamp_ratings_lamp_id_fkey", columns: [t.lampId], foreignColumns: [lamps.id] }).onDelete("cascade"),
    foreignKey({ name: "lamp_ratings_user_id_fkey", columns: [t.userId], foreignColumns: [users.id] }).onDelete("cascade"),
    uniqueIndex("lamp_ratings_lamp_user_key").on(t.lampId, t.userId),
    check("lamp_ratings_stars_check", sql`stars >= 1 AND stars <= 5`),
  ],
);
