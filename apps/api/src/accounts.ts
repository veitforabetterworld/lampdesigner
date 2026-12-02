import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { FastifyRequest } from "fastify";
import { AuthService, authFail, isAuthError, type AuthMailer, type RequestInfo, type UserId } from "@veit/auth-server";
import { createPgAuthStore } from "@veit/auth-server/pg";
import { createSecretBox } from "@veit/secret-box";
import { db, pool } from "./db/client.js";
import { users } from "./db/framework-tables.js";
import { lamps } from "./db/schema.js";
import { env } from "./env.js";
import { HttpError } from "./http.js";
import { mailSender, smtpMailer } from "./mail.js";
import { MFA_TOTP_CONTEXT } from "./secrets.js";
import { appSettings } from "./settings.js";

/**
 * Konten (veit-framework: @veit/auth-server). Offene Registrierung mit E-Mail und Passwort; wer Lampen speichern oder
 * bewerten will, braucht eine bestätigte Adresse (solange Mails gehen). Admin ist, wer users.is_admin hat: der erste
 * Nutzer (Code-Migration aus ADMIN_EMAIL) und wen ein Admin dazu macht.
 */

let mfaKey = "";

/** Liest die internen Schlüssel und legt fehlende an; läuft vor dem Start der API. */
export async function ensureAccountSecrets(): Promise<void> {
  mfaKey = await appSettings.ensureGenerated("auth_mfa_key");
}

export async function isAdmin(userId: UserId): Promise<boolean> {
  const [row] = await db.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, String(userId)));
  return row?.isAdmin ?? false;
}

/**
 * Neue Konten bestätigen ihre Adresse per Mail. Standard: an, sobald SMTP eingerichtet ist; der Admin kann es
 * ausdrücklich an- oder ausschalten (app_settings.account_verification = "1" / "0").
 */
export async function verificationRequired(): Promise<boolean> {
  const value = await appSettings.get("account_verification");
  if (value === "1") return true;
  if (value === "0") return false;
  return mailSender.configured();
}

export async function setVerificationRequired(on: boolean): Promise<void> {
  await appSettings.set("account_verification", on ? "1" : "0");
}

/** Test-Mail mit den gültigen SMTP-Einstellungen an den angemeldeten Admin. */
export async function sendSmtpTestMail(to: string): Promise<void> {
  if (!(await mailSender.configured())) throw new HttpError(400, "settings.smtp_missing");
  try {
    await mailSender.send({
      to,
      subject: "Lampdesigner: Test-Mail",
      text: "Diese Test-Mail kommt aus dem Adminbereich des Lampdesigners. Der Mailversand ist richtig eingerichtet.",
    });
  } catch (error) {
    throw new HttpError(502, "settings.test_mail_failed", error instanceof Error ? error.message : String(error));
  }
}

const mailer: AuthMailer = {
  ...smtpMailer,
  sendVerification: async (input) => {
    if (!(await verificationRequired())) return;
    await smtpMailer.sendVerification(input);
  },
};

/** Markiert die Adresse als bestätigt (ohne Mail), z. B. solange keine Mails gehen. */
async function markVerified(userId: UserId): Promise<void> {
  await db
    .update(users)
    .set({ emailVerifiedAt: sql`COALESCE(${users.emailVerifiedAt}, NOW())`, emailVerificationToken: null, emailVerificationExpiresAt: null })
    .where(eq(users.id, String(userId)));
}

export const authService = new AuthService({
  store: createPgAuthStore(pool),
  mailer,
  secretBox: createSecretBox({ key: () => mfaKey, context: MFA_TOTP_CONTEXT }),
  totpIssuer: "Lampdesigner",
  // Seiten von apps/web.
  verifyEmailUrl: (token, origin) => `${env.publicUrl || origin}/e-mail-bestaetigen?token=${encodeURIComponent(token)}`,
  resetPasswordUrl: (token, origin) => `${env.publicUrl || origin}/passwort-neu?token=${encodeURIComponent(token)}`,
  afterRegister: async (userId) => {
    // Ersteinrichtung ohne Code-Migration (lokal): solange es keinen Admin gibt, wird das erste Konto einer.
    await db
      .update(users)
      .set({ isAdmin: true })
      .where(and(eq(users.id, String(userId)), sql`NOT EXISTS (SELECT 1 FROM users WHERE is_admin)`));
    if (!(await verificationRequired())) await markVerified(userId);
  },
  beforeDeleteUser: async (userId) => {
    if (!(await isAdmin(userId))) return;
    const others = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.isAdmin, true), ne(users.id, String(userId))))
      .limit(1);
    if (others.length === 0) authFail("auth.last_admin", 400);
  },
});

/** Für registerFastifyAuth (app.ts): Session-Cookie und das Admin-Flag in GET /me und den Login-Antworten. */
export const AUTH_COOKIE = "ld_session";
export const extendUser = async (user: { id: UserId }) => ({ is_admin: await isAdmin(user.id) });

// ------------------------------------------------------------------------------------------- Benutzerverwaltung

export type AccountRow = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  email_verified_at: Date | null;
  is_admin: boolean;
  created_at: Date;
  lamp_count: number;
};

const accountColumns = {
  id: users.id,
  email: users.email,
  first_name: users.firstName,
  last_name: users.lastName,
  email_verified_at: users.emailVerifiedAt,
  is_admin: users.isAdmin,
  created_at: users.createdAt,
  lamp_count: sql<number>`(SELECT count(*)::int FROM ${lamps} WHERE ${lamps.userId} = ${users.id})`,
};

export async function listAccounts(): Promise<AccountRow[]> {
  return db.select(accountColumns).from(users).orderBy(asc(users.id));
}

async function accountById(id: string): Promise<AccountRow> {
  const [row] = await db.select(accountColumns).from(users).where(eq(users.id, id));
  if (!row) throw new HttpError(404, "auth.user_not_found");
  return row;
}

export async function approveAccount(id: string): Promise<AccountRow> {
  await accountById(id);
  await markVerified(id);
  return accountById(id);
}

export async function setAccountAdmin(actorId: UserId, id: string, admin: boolean): Promise<AccountRow> {
  if (!admin && String(actorId) === id) throw new HttpError(400, "account.admin_self");
  await accountById(id);
  await db.update(users).set({ isAdmin: admin }).where(eq(users.id, id));
  return accountById(id);
}

export async function removeAccount(actorId: UserId, targetId: string): Promise<void> {
  if (String(actorId) === targetId) throw new HttpError(400, "account.delete_self");
  await accountById(targetId);
  try {
    await authService.deleteAccount(targetId);
  } catch (error) {
    if (isAuthError(error) && error.code === "auth.last_admin") throw new HttpError(400, "auth.last_admin");
    throw error;
  }
}

function firstHeader(req: FastifyRequest, name: string): string {
  const value = req.headers[name];
  return String(Array.isArray(value) ? value[0] : (value ?? "")).split(",")[0].trim();
}

/** Wie @veit/auth-server: Herkunft der Web-App aus X-Forwarded-Proto/-Host (nginx), für den Link in der Mail. */
function requestInfo(req: FastifyRequest): RequestInfo {
  const proto = req.protocol === "https" || firstHeader(req, "x-forwarded-proto") === "https" ? "https" : "http";
  const host = firstHeader(req, "x-forwarded-host") || firstHeader(req, "host") || "localhost";
  return { ip: req.ip ?? null, userAgent: firstHeader(req, "user-agent") || null, origin: env.publicUrl || `${proto}://${host}`, deviceName: null };
}

/** Passwort-Reset für ein Konto anstoßen (Mail mit Link an den Nutzer). */
export async function sendResetLink(targetId: string, req: FastifyRequest): Promise<void> {
  const account = await accountById(targetId);
  try {
    await authService.requestPasswordReset(account.email, requestInfo(req));
  } catch (error) {
    if (!isAuthError(error)) throw error;
    throw new HttpError(error.status, error.code);
  }
}

/** Darf das Konto Lampen speichern und bewerten? Bestätigte Adresse, solange die Bestätigung verlangt wird. */
export async function canPublish(userId: UserId): Promise<boolean> {
  const [row] = await db.select({ verified: users.emailVerifiedAt }).from(users).where(eq(users.id, String(userId)));
  if (!row) return false;
  return row.verified !== null || !(await verificationRequired());
}
