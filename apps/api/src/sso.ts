import type { FastifyInstance } from "fastify";
import type { FastifyAuth } from "@veit/auth-server/fastify";
import { oidcOptionsFromEnv, registerFastifyOidc } from "@veit/oidc-client";
import { accountServiceClient, reportServiceUse } from "./account-grant.js";

/**
 * Anmeldung über das zentrale Konto (ZITADEL auf account.plenivo.de, veit-framework/docs/sso.md). Name, E-Mail,
 * Profilbild und die Admin-Rolle kommen bei jedem Login von dort. Der Lampdesigner ist offen: jedes Konto darf rein.
 *
 * Beim Login meldet der Dienst die Nutzung ans Konto (account-grant.ts), damit er dort als verbunden gilt.
 *
 * SSO_ISSUER (Instanz-Datei), SSO_CLIENT_ID und SSO_CLIENT_SECRET (STATE_DIR/env, von veit-konto/scripts/provision.ts).
 * Ohne die Werte gibt es keine Anmeldung; unter NODE_ENV=production ist das ein Startfehler.
 */
export function registerSso(app: FastifyInstance, auth: FastifyAuth, prefix: string, publicUrl: string): void {
  const sso = oidcOptionsFromEnv();
  if (!sso || !publicUrl) {
    app.log.warn("[sso] SSO_ISSUER/SSO_CLIENT_ID/SSO_CLIENT_SECRET oder PUBLIC_URL fehlen: keine Anmeldung möglich");
    return;
  }
  const account = accountServiceClient();
  registerFastifyOidc(app, {
    ...sso,
    auth,
    prefix,
    // nginx reicht /api/… ohne /api an die API weiter.
    redirectUri: `${publicUrl}/api${prefix}/auth/callback`,
    postLogoutRedirectUri: `${publicUrl}/`,
    deniedPath: "/anmelden",
    onLogin: (_user, claims) => reportServiceUse(account, claims, app.log),
  });
}
