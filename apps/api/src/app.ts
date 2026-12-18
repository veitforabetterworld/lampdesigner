import helmet from "@fastify/helmet";
import type { FastifyInstance } from "fastify";
import { registerFastifyAuth } from "@veit/auth-server/fastify";
import { checkDatabase } from "@veit/db";
import { storageHealthCheck } from "@veit/file-storage/fastify";
import { createApp as createVeitApp, rateLimit, registerHealthRoutes } from "@veit/node-server";
import { AUTH_COOKIE, authService } from "./accounts.js";
import { registerAdminRoutes } from "./admin.js";
import { pool } from "./db/client.js";
import { env } from "./env.js";
import { registerBodyParsers, registerErrorHandlers } from "./http.js";
import { registerLinkPreview } from "./linkPreview.js";
import { storageDir } from "./paths.js";
import { registerLampRoutes } from "./routes/lamps.js";
import { registerSso } from "./sso.js";

/** Alle Routen der API liegen unter /v1; nginx reicht /api/… ohne Präfix weiter. */
export const PREFIX = "/v1";

/** Anmelden, Registrieren, Passwort-Reset: höchstens 30 POST je Minute und Adresse. */
const authLimit = rateLimit({ name: "auth", max: 30, windowMs: 60_000 });

/** Die Fastify-App ohne Start (index.ts startet sie mit listen, die Tests auf einem freien Port). */
export async function createApp(): Promise<FastifyInstance> {
  const app = await createVeitApp({
    // nginx auf dem Pi setzt X-Forwarded-For; ein Hop über Loopback.
    trustProxy: "loopback",
    bodyLimit: 512 * 1024,
    // Web-App und API kommen von derselben Herkunft; keine CORS-Header.
    corsOrigins: false,
  });
  await app.register(helmet, { crossOriginResourcePolicy: { policy: "same-origin" } });
  registerBodyParsers(app);
  registerErrorHandlers(app);

  // Lebt: GET /v1/health { ok: true }; bereit (Datenbank erreichbar): GET /v1/health/ready, prüft release.sh. Dazu
  // GET /health ohne Präfix für den Host-Check auf dem Pi (veit-health, Standard des Frameworks).
  // Der Dateispeicher (Vorschaubilder) wird mitgeprüft, aber nur gewarnt: wenig Platz oder fehlendes Schreibrecht steht
  // im Log und in der Antwort, ein Release scheitert nicht daran.
  const storageCheck = storageHealthCheck(storageDir(), app.log);
  registerHealthRoutes(app, {
    serviceName: "lampdesigner-api",
    prefix: PREFIX,
    checks: {
      db: () => checkDatabase(pool),
      storage: () =>
        storageCheck().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          app.log.warn({ path: storageDir(), err: message }, "storage: not ready");
          return { warning: message };
        }),
    },
  });
  app.get("/health", async () => ({ ok: true as const }));

  app.addHook("preHandler", async (req, reply) => {
    if (req.method === "POST" && req.url.startsWith(`${PREFIX}/auth/`)) return authLimit.call(app, req, reply);
  });

  // Sitzung (Cookie ld_session) wird bei jeder Anfrage aufgelöst (getAuthUser). Konten kommen vom zentralen Konto
  // (sso.ts); die lokalen Kontowege (Registrieren, Passwort, MFA) nur im Notfall mit LOCAL_LOGIN=1.
  const auth = registerFastifyAuth(app, {
    service: authService,
    cookieName: AUTH_COOKIE,
    prefix: PREFIX,
    localLogin: process.env.LOCAL_LOGIN === "1",
    ...(env.publicUrl ? { origin: () => env.publicUrl } : {}),
  });
  registerSso(app, auth, PREFIX, env.publicUrl);

  registerAdminRoutes(app, PREFIX, auth);
  await registerLampRoutes(app, PREFIX);
  // index.html mit Meta-Tags je URL für Crawler (nginx: Seitenaufrufe von Linkvorschau-Bots, deploy/nginx-instance.conf).
  registerLinkPreview(app, PREFIX);
  return app;
}
