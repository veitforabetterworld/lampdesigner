import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT } from "./paths.js";

export { ROOT };

/*
 * Konfiguration. Auf dem Host (Instanz `lampdesigner`, deploy/) setzt pm2 nichts Geheimes: Node liest STATE_DIR/env
 * (SSO_CLIENT_*, SMTP_*, MAIL_FROM, PUBLIC_URL) und die Instanz-Datei /etc/veit/lampdesigner/instance.env
 * (DATABASE_URL) selbst per --env-file (veit-framework/scripts/deploy/ecosystem.cjs); dazu kommen aus dem Ökosystem
 * PORT, HOST, DOMAIN, STATE_DIR. Lokal liest die API die .env im Repo-Root.
 */
const envFile = resolve(ROOT, ".env");
if (existsSync(envFile) && process.env.NODE_ENV !== "test" && !process.env.STATE_DIR) process.loadEnvFile(envFile);

const domain = process.env.DOMAIN?.trim();

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "postgres://lampdesigner:lampdesigner@localhost:5436/lampdesigner",
  host: process.env.HOST ?? process.env.API_HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 3060),
  /** Öffentliche Adresse der Web-App, für Links in Mails. */
  publicUrl: (process.env.PUBLIC_URL ?? (domain ? `https://${domain}` : "")).replace(/\/$/, ""),
};
