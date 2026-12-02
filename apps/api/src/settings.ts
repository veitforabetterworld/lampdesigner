import { createAppSettings } from "@veit/app-settings";
import { PLENIVO_SMTP_SETTING_KEYS } from "@veit/app-settings/smtp";
import { pool } from "./db/client.js";
import { credentialsBox } from "./secrets.js";

/** Einmal erzeugt, nur vom Server benutzt, nie an den Browser geschickt. */
export const INTERNAL_SECRETS = ["auth_mfa_key"] as const;

/**
 * app_settings (@veit/app-settings): Freischaltung per Mail, intern erzeugte Schlüssel und SMTP als Rückfall, wenn in
 * STATE_DIR/env nichts steht. Gleiche Schlüssel wie plenivo (smtp_host, smtp_pass, mail_from, …), damit auch die
 * Umgebungsvariablen dieselben Namen haben (mail.ts).
 */
export const SMTP_KEYS = PLENIVO_SMTP_SETTING_KEYS;

export const appSettings = createAppSettings({
  pool,
  secretBox: credentialsBox,
  secretKeys: [...INTERNAL_SECRETS, SMTP_KEYS.password],
});

/** Was der Adminbereich listet und ändern darf (SMTP für die Konto-Mails). */
export const ADMIN_SETTING_KEYS = Object.values(SMTP_KEYS).filter((key): key is string => typeof key === "string");
