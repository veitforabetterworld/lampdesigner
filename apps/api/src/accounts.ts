import { AuthService } from "@veit/auth-server";
import { createPgAuthStore } from "@veit/auth-server/pg";
import { createSecretBox } from "@veit/secret-box";
import { pool } from "./db/client.js";
import { env } from "./env.js";
import { deleteLampsOfUser } from "./lamps.js";
import { smtpMailer } from "./mail.js";
import { MFA_TOTP_CONTEXT } from "./secrets.js";
import { appSettings } from "./settings.js";

/**
 * Konten (veit-framework: @veit/auth-server). Angemeldet wird über das zentrale Konto (sso.ts); Name, E-Mail, Bild,
 * users.is_admin und die Rollen folgen bei jedem Login dem Konto. Registrieren und Passwort gibt es hier nur im
 * Notfall-Login (LOCAL_LOGIN=1); ein dort angelegtes Konto gilt sofort als bestätigt und wird nie Admin.
 */

let mfaKey = "";

/** Liest die internen Schlüssel und legt fehlende an; läuft vor dem Start der API. */
export async function ensureAccountSecrets(): Promise<void> {
  mfaKey = await appSettings.ensureGenerated("auth_mfa_key");
}

export const authService = new AuthService({
  store: createPgAuthStore(pool),
  // Konten aus dem Notfall-Login gelten als bestätigt (afterRegister): keine Bestätigungsmail.
  mailer: { ...smtpMailer, sendVerification: async () => {} },
  secretBox: createSecretBox({ key: () => mfaKey, context: MFA_TOTP_CONTEXT }),
  totpIssuer: "Lampdesigner",
  // Seiten von apps/web.
  verifyEmailUrl: (token, origin) => `${env.publicUrl || origin}/e-mail-bestaetigen?token=${encodeURIComponent(token)}`,
  resetPasswordUrl: (token, origin) => `${env.publicUrl || origin}/passwort-neu?token=${encodeURIComponent(token)}`,
  // Konto löschen (Adminbereich oder „Konto löschen“): Lampen und ihre Vorschaubilder zuerst, sonst blieben die
  // Bilddateien nach dem ON DELETE CASCADE der Zeilen liegen.
  beforeDeleteUser: async (userId) => {
    await deleteLampsOfUser(String(userId));
  },
  afterRegister: async (userId) => {
    await pool.query(
      `UPDATE users SET email_verified_at = NOW(), email_verification_token = NULL, email_verification_expires_at = NULL WHERE id = $1`,
      [userId],
    );
  },
});

/** Für registerFastifyAuth (app.ts): Session-Cookie. */
export const AUTH_COOKIE = "ld_session";

/** Zahl der Lampen je Konto für die Benutzerliste des Adminbereichs. */
export async function lampCounts(ids: string[]): Promise<Map<string, Record<string, unknown>>> {
  const { rows } = await pool.query<{ id: string; lamp_count: number }>(
    `SELECT u.id::text AS id, count(l.id)::int AS lamp_count FROM users u LEFT JOIN lamps l ON l.user_id = u.id
      WHERE u.id = ANY($1::bigint[]) GROUP BY u.id`,
    [ids],
  );
  return new Map(rows.map((row) => [row.id, { lamp_count: row.lamp_count }]));
}
