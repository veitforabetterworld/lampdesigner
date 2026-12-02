import { smtpSettingsFromAppSettings, smtpSettingsFromValues, type AppSmtpSettings } from "@veit/app-settings/smtp";
import { createSmtpMailer, createSmtpSender, type MailTexts } from "@veit/auth-server/smtp";
import { appSettings, SMTP_KEYS } from "./settings.js";

/**
 * Mailversand (Adresse bestätigen, Passwort vergessen, Test-Mail des Admins).
 *
 * Auf dem Pi stehen die SMTP-Werte in STATE_DIR/env, übernommen aus plenivo. plenivo speichert sie unter den
 * Schlüsseln smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, mail_from, smtp_url und
 * smtp_tls_reject_unauthorized (PLENIVO_SMTP_SETTING_KEYS); als Umgebungsvariablen heißen sie gleich, nur groß:
 * SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM, SMTP_URL, SMTP_TLS_REJECT_UNAUTHORIZED.
 * SMTP_PASSWORD gilt als anderer Name für SMTP_PASS. Ohne SMTP_HOST und SMTP_URL in der Umgebung gelten die
 * Einstellungen aus dem Adminbereich (app_settings).
 */

const DEFAULT_FROM = "Lampdesigner <noreply@veitgoetz.de>";

/** Die SMTP-Werte aus der Umgebung als Einstellungen; null, wenn dort kein Server steht. */
export function smtpFromEnv(environment: NodeJS.ProcessEnv = process.env): AppSmtpSettings | null {
  const values: Record<string, string | undefined> = {};
  for (const key of Object.values(SMTP_KEYS)) {
    if (typeof key === "string") values[key] = environment[key.toUpperCase()];
  }
  values[SMTP_KEYS.password] ??= environment.SMTP_PASSWORD;
  return smtpSettingsFromValues(values, { keys: SMTP_KEYS, defaultFrom: DEFAULT_FROM });
}

const fromAppSettings = smtpSettingsFromAppSettings(appSettings, { keys: SMTP_KEYS, defaultFrom: DEFAULT_FROM });

/** Umgebung vor Adminbereich; bei jeder Mail neu gelesen. */
export async function smtpSettings(): Promise<AppSmtpSettings | null> {
  return smtpFromEnv() ?? (await fromAppSettings());
}

export const SMTP_FROM_ENV = () => smtpFromEnv() !== null;

/** Konto-Mails zweisprachig (die Sprache des Empfängers kennt der Server nicht). */
export function lampMailTexts(appName = "Lampdesigner"): MailTexts {
  const two = (de: string, en: string) => `${de}\n\n—\n\n${en}`;
  return {
    appName,
    verifySubject: `${appName}: E-Mail-Adresse bestätigen / Confirm your e-mail address`,
    verifyBody: (url) =>
      two(
        `Hallo,\n\nbitte bestätige deine E-Mail-Adresse für den ${appName} über diesen Link:\n\n${url}\n\nDer Link ist 24 Stunden gültig. Wenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren.`,
        `Hello,\n\nplease confirm your e-mail address for the ${appName} with this link:\n\n${url}\n\nThe link is valid for 24 hours. If you did not sign up, you can ignore this message.`,
      ),
    resetSubject: `${appName}: Passwort zurücksetzen / Reset your password`,
    resetBody: (url) =>
      two(
        `Hallo,\n\nüber diesen Link setzt du ein neues Passwort für den ${appName}:\n\n${url}\n\nDer Link ist eine Stunde gültig. Wenn du das nicht angefordert hast, ändert sich nichts.`,
        `Hello,\n\nuse this link to set a new password for the ${appName}:\n\n${url}\n\nThe link is valid for one hour. If you did not ask for it, nothing changes.`,
      ),
    mfaLoginSubject: `${appName}: Anmeldecode / Sign-in code`,
    mfaLoginBody: (code) => two(`Dein Anmeldecode: ${code}\n\nEr ist fünf Minuten gültig.`, `Your sign-in code: ${code}\n\nIt is valid for five minutes.`),
    mfaSetupSubject: `${appName}: Code für die Zwei-Faktor-Anmeldung / Two-factor code`,
    mfaSetupBody: (code) =>
      two(
        `Mit diesem Code schaltest du die Anmeldung per E-Mail-Code ein: ${code}\n\nEr ist 15 Minuten gültig.`,
        `Use this code to turn on sign-in with an e-mail code: ${code}\n\nIt is valid for 15 minutes.`,
      ),
  };
}

export const smtpMailer = createSmtpMailer(smtpSettings, lampMailTexts());
/** Mails der App selbst (Test-Mail des Admins). */
export const mailSender = createSmtpSender(smtpSettings);
