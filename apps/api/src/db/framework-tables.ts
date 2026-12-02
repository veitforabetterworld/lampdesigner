import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { bigintText } from "./columns.js";

/**
 * Tabelle `users` von @veit/auth-server, soweit lampdesigner sie liest oder auf sie verweist. Angelegt wird sie vom
 * Paket selbst (AUTH_SCHEMA_SQL, idempotent, siehe migrations.ts). Diese Datei liegt bewusst nicht in
 * drizzle.config.ts: drizzle-kit erzeugt für sie keine Migrationen.
 *
 * Ausnahme: users.is_admin (die Admin-Rolle, wie in den anderen Projekten) gehört lampdesigner; die erste Migration
 * (drizzle/0000_initial.sql, Ende) legt die Spalte an.
 */

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const users = pgTable("users", {
  id: bigintText("id").primaryKey(),
  email: text("email").notNull(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerifiedAt: tz("email_verified_at"),
  emailVerificationToken: text("email_verification_token"),
  emailVerificationExpiresAt: tz("email_verification_expires_at"),
  createdAt: tz("created_at").notNull(),
  isAdmin: boolean("is_admin").notNull(),
});
