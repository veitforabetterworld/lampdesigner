import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { z } from "zod";
import { registerFastifyAppSettings } from "@veit/app-settings/fastify";
import { getAuthUser } from "@veit/auth-server/fastify";
import {
  approveAccount,
  isAdmin,
  listAccounts,
  removeAccount,
  sendResetLink,
  sendSmtpTestMail,
  setAccountAdmin,
  setVerificationRequired,
  verificationRequired,
} from "./accounts.js";
import { HttpError, parse } from "./http.js";
import { SMTP_FROM_ENV } from "./mail.js";
import { registerAdminLampRoutes } from "./routes/lamps.js";
import { ADMIN_SETTING_KEYS, appSettings } from "./settings.js";

/** Nur angemeldete Admins: 401 { code: auth.unauthenticated }, 403 { code: admin.required }. */
export const requireAdmin: preHandlerAsyncHookHandler = async (req, reply) => {
  const user = getAuthUser(req);
  if (!user) return reply.status(401).send({ code: "auth.unauthenticated" });
  if (!(await isAdmin(user.id))) return reply.status(403).send({ code: "admin.required" });
};

const userIdParam = z.string().regex(/^\d+$/);

function actorOf(req: FastifyRequest) {
  const actor = getAuthUser(req);
  if (!actor) throw new HttpError(401, "auth.unauthenticated");
  return actor;
}

const idOf = (req: FastifyRequest) => parse(userIdParam, (req.params as { id?: string }).id);

/** Adminbereich ({prefix}/admin): Benutzer, Lampen und Einstellungen (SMTP mit Test-Mail), wie in den Vorlagen. */
export function registerAdminRoutes(app: FastifyInstance, prefix: string): void {
  const base = `${prefix}/admin`;
  const admin = { preHandler: requireAdmin };

  app.get(`${base}/users`, admin, async () => ({
    users: await listAccounts(),
    verification_required: await verificationRequired(),
  }));

  app.put(`${base}/users/verification`, admin, async (req) => {
    const body = parse(z.object({ enabled: z.boolean() }), req.body);
    await setVerificationRequired(body.enabled);
    return { verification_required: await verificationRequired() };
  });

  app.post(`${base}/users/:id/approve`, admin, async (req) => approveAccount(idOf(req)));

  app.put(`${base}/users/:id/admin`, admin, async (req) => {
    const body = parse(z.object({ admin: z.boolean() }), req.body);
    return setAccountAdmin(actorOf(req).id, idOf(req), body.admin);
  });

  app.post(`${base}/users/:id/password-reset`, admin, async (req) => {
    await sendResetLink(idOf(req), req);
    return { ok: true };
  });

  app.delete(`${base}/users/:id`, admin, async (req, reply) => {
    await removeAccount(actorOf(req).id, idOf(req));
    return reply.status(204).send();
  });

  registerAdminLampRoutes(app, base, admin);

  // Ob die SMTP-Werte aus STATE_DIR/env kommen (dann gelten die Einstellungen unten nicht).
  app.get(`${base}/mail`, admin, async () => ({ smtp_from_env: SMTP_FROM_ENV() }));

  // Test-Mail mit den gültigen SMTP-Einstellungen an den angemeldeten Admin.
  app.post(`${base}/settings/test-mail`, admin, async (req) => {
    await sendSmtpTestMail(actorOf(req).email);
    return { ok: true };
  });

  // GET/PUT /settings und GET /settings/:key/secret (maskierte Liste, gespeichertes Passwort anzeigen).
  registerFastifyAppSettings(app, {
    settings: appSettings,
    keys: ADMIN_SETTING_KEYS,
    prefix: `${base}/settings`,
    guard: requireAdmin,
  });
}
