import type { FastifyInstance, FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import { z } from "zod";
import {
  buildLampTriangles,
  lampParamsSchema,
  LampTooComplexError,
  MAX_TRIANGLES,
  MIN_STL_BORDER,
  writeBinaryStl,
} from "@lampdesigner/lamp";
import { getAuthUser } from "@veit/auth-server/fastify";
import { registerFastifyRawImageRoute } from "@veit/file-storage/fastify";
import { HttpError, parse, PREVIEW_MAX_BYTES } from "../http.js";
import {
  createLamp,
  deleteLamp,
  getLamp,
  lampForDownload,
  listLamps,
  rateLamp,
  requirePreviewWrite,
  setHidden,
  swapPreviewFile,
  updateLamp,
  type Viewer,
} from "../lamps.js";
import { fileStorage, previewFileOfKey, previewKey } from "../storage.js";

/** Wer fragt; Admin ist, wer die Rolle `admin` im zentralen Konto hat (users.is_admin, bei jedem Login gesetzt). */
export async function viewerOf(req: FastifyRequest): Promise<Viewer> {
  const user = getAuthUser(req);
  if (!user) return null;
  return { id: String(user.id), isAdmin: user.isAdmin };
}

async function signedIn(req: FastifyRequest): Promise<NonNullable<Viewer>> {
  const viewer = await viewerOf(req);
  if (!viewer) throw new HttpError(401, "auth.unauthenticated");
  return viewer;
}

const name = z.string().trim().min(1).max(80);
const visibility = z.enum(["public", "private"]);
const createBody = z.object({
  name,
  params: lampParamsSchema,
  visibility: visibility.default("public"),
  remix_of: z.string().uuid().nullable().optional(),
});
const updateBody = z.object({ name: name.optional(), params: lampParamsSchema.optional(), visibility: visibility.optional() });
const listQuery = z.object({
  scope: z.enum(["gallery", "mine", "all"]).default("gallery"),
  sort: z.enum(["new", "top", "old"]).default("new"),
  q: z.string().max(80).default(""),
  visibility: visibility.optional(),
  hidden: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
const idOf = (req: FastifyRequest) => String((req.params as { id?: string }).id ?? "");

/** Dateiname für Downloads: Buchstaben, Ziffern, Bindestrich (ASCII), dazu der volle Name in filename*. */
function downloadName(lampName: string, ext: string): string {
  const ascii = lampName
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "lampe";
  return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(`${lampName}.${ext}`)}`;
}

/** Lampen ({prefix}/lamps): Galerie, eigene Lampen, Bearbeiten, Remix, Bewertung, Vorschau, STL. */
export async function registerLampRoutes(app: FastifyInstance, prefix: string): Promise<void> {
  const base = `${prefix}/lamps`;

  app.get(base, async (req, reply) => {
    const query = parse(listQuery, req.query);
    if (query.scope === "all") throw new HttpError(404, "not_found");
    void reply.header("cache-control", "no-store");
    return listLamps(query, await viewerOf(req));
  });

  app.post(base, async (req, reply) => {
    const viewer = await signedIn(req);
    const body = parse(createBody, req.body);
    const lamp = await createLamp(viewer.id, { ...body, remix_of: body.remix_of ?? null }, viewer);
    return reply.status(201).send(lamp);
  });

  app.get(`${base}/:id`, async (req, reply) => {
    void reply.header("cache-control", "no-store");
    return getLamp(idOf(req), await viewerOf(req));
  });

  app.put(`${base}/:id`, async (req) => updateLamp(idOf(req), parse(updateBody, req.body), await signedIn(req)));

  app.delete(`${base}/:id`, async (req, reply) => {
    await deleteLamp(idOf(req), await signedIn(req));
    return reply.status(204).send();
  });

  app.put(`${base}/:id/rating`, async (req) => {
    const body = parse(z.object({ stars: z.number().int().min(1).max(5) }), req.body);
    return rateLamp(idOf(req), body.stars, await signedIn(req));
  });

  app.delete(`${base}/:id/rating`, async (req) => rateLamp(idOf(req), null, await signedIn(req)));

  // Vorschaubild (aus dem Canvas des Browsers), @veit/file-storage: PUT nur Besitzer, Typ nach Magic Bytes (PNG,
  // JPEG, WebP, mindestens 64 Bytes, sonst 415 invalid_image), höchstens PREVIEW_MAX_BYTES; ersetzt das alte Bild
  // atomar und löscht es; Antwort die Lampe mit neuer preview_url. GET für alle, die die Lampe sehen dürfen.
  const publicPreview = new WeakMap<FastifyRequest, boolean>();
  await registerFastifyRawImageRoute(app, {
    path: `${base}/:id/preview`,
    storage: fileStorage(),
    maxBytes: PREVIEW_MAX_BYTES,
    authorize: async (req) => {
      const viewer = await signedIn(req);
      await requirePreviewWrite(idOf(req), viewer);
      return viewer;
    },
    replace: async (_viewer, key, req) => {
      const old = await swapPreviewFile(idOf(req), previewFileOfKey(key), { touch: true });
      return old ? previewKey(old) : null;
    },
    respond: (viewer, _key, req) => getLamp(idOf(req), viewer),
    load: async (req) => {
      const lamp = await lampForDownload(idOf(req), await viewerOf(req));
      publicPreview.set(req, lamp.isPublic);
      return lamp.previewFile ? previewKey(lamp.previewFile) : null;
    },
    // Die URL trägt die Version (?v=…); öffentliche Bilder dürfen Browser und nginx lange halten.
    cacheControl: (req) => (publicPreview.get(req) ? "public, max-age=604800" : "private, max-age=604800"),
  });

  app.get(`${base}/:id/stl`, async (req, reply) => {
    const lamp = await lampForDownload(idOf(req), await viewerOf(req));
    let triangles;
    try {
      // Binäres STL mit geschlossener Hülle; Lampen ohne Wandstärke bekommen MIN_STL_BORDER.
      triangles = buildLampTriangles(lamp.params, { minBorder: MIN_STL_BORDER }, MAX_TRIANGLES);
    } catch (error) {
      if (error instanceof LampTooComplexError) throw new HttpError(413, "lamp.too_complex");
      throw error;
    }
    const bytes = writeBinaryStl(triangles.positions(), lamp.name);
    void reply.header("content-disposition", downloadName(lamp.name, "stl"));
    void reply.header("cache-control", "no-store");
    return reply.type("model/stl").send(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  });
}

/** Lampen im Adminbereich: alle sehen, ausblenden. */
export function registerAdminLampRoutes(app: FastifyInstance, base: string, options: { preHandler: preHandlerAsyncHookHandler }): void {
  app.get(`${base}/lamps`, options, async (req) => {
    const query = parse(listQuery, req.query);
    return listLamps({ ...query, scope: "all" }, await viewerOf(req));
  });
  app.put(`${base}/lamps/:id/hidden`, options, async (req) => {
    const body = parse(z.object({ hidden: z.boolean() }), req.body);
    return setHidden(idOf(req), body.hidden, await viewerOf(req));
  });
}


