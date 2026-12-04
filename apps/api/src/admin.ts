import type { FastifyInstance } from "fastify";
import { registerFastifyAppSettings } from "@veit/app-settings/fastify";
import { getAuthUser, registerFastifyAdminUsers, zitadelConsoleUrl, type FastifyAuth } from "@veit/auth-server/fastify";
import { lampCounts } from "./accounts.js";
import { pool } from "./db/client.js";
import { mailSender, SMTP_FROM_ENV } from "./mail.js";
import { registerAdminLampRoutes } from "./routes/lamps.js";
import { ADMIN_SETTING_KEYS, appSettings } from "./settings.js";

/**
 * Adminbereich ({prefix}/admin), nur mit der Rolle `admin` im zentralen Konto (auth.requireAdmin): Benutzer (Liste
 * aus dem Framework mit Zahl der Lampen, Löschen), Lampen, Einstellungen (SMTP mit Test-Mail).
 */
export function registerAdminRoutes(app: FastifyInstance, prefix: string, auth: FastifyAuth): void {
  const base = `${prefix}/admin`;
  const admin = { preHandler: auth.requireAdmin };
  const issuer = process.env.SSO_ISSUER;

  registerFastifyAdminUsers(app, {
    auth,
    db: pool,
    prefix: base,
    manageUrl: issuer ? zitadelConsoleUrl(issuer) : null,
    extend: lampCounts,
    allowDelete: true,
  });

  registerAdminLampRoutes(app, base, admin);

  // Ob die SMTP-Werte aus STATE_DIR/env kommen (dann gelten die Einstellungen unten nicht).
  app.get(`${base}/mail`, admin, async () => ({ smtp_from_env: SMTP_FROM_ENV() }));

  // GET/PUT /settings, GET /settings/:key/secret und POST /settings/test-mail an den angemeldeten Admin.
  registerFastifyAppSettings(app, {
    settings: appSettings,
    keys: ADMIN_SETTING_KEYS,
    prefix: `${base}/settings`,
    guard: auth.requireAdmin,
    testMail: { sender: mailSender, to: (req) => getAuthUser(req)?.email, appName: "Lampdesigner" },
  });
}
