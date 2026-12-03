import { createReadStream, existsSync } from "node:fs";
import { extname, join } from "node:path";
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
import { canPublish, isAdmin } from "../accounts.js";
import { HttpError, parse } from "../http.js";
import {
  createLamp,
  deleteLamp,
  getLamp,
  lampForDownload,
  listLamps,
  PREVIEW_CONTENT_TYPES,
  rateLamp,
  savePreview,
  setHidden,
  updateLamp,
  type Viewer,
} from "../lamps.js";
import { previewDir } from "../paths.js";

export async function viewerOf(req: FastifyRequest): Promise<Viewer> {
  const user = getAuthUser(req);
  if (!user) return null;
  return { id: String(user.id), isAdmin: await isAdmin(user.id) };
}

async function signedIn(req: FastifyRequest): Promise<NonNullable<Viewer>> {
  const viewer = await viewerOf(req);
  if (!viewer) throw new HttpError(401, "auth.unauthenticated");
  return viewer;
}

/** Angemeldet und Adresse bestätigt (solange die Bestätigung verlangt wird). */
async function publisher(req: FastifyRequest): Promise<NonNullable<Viewer>> {
  const viewer = await signedIn(req);
  if (!(await canPublish(viewer.id))) throw new HttpError(403, "account.unverified");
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
export function registerLampRoutes(app: FastifyInstance, prefix: string): void {
  const base = `${prefix}/lamps`;

  app.get(base, async (req, reply) => {
    const query = parse(listQuery, req.query);
    if (query.scope === "all") throw new HttpError(404, "not_found");
    void reply.header("cache-control", "no-store");
    return listLamps(query, await viewerOf(req));
  });

  app.post(base, async (req, reply) => {
    const viewer = await publisher(req);
    const body = parse(createBody, req.body);
    const lamp = await createLamp(viewer.id, { ...body, remix_of: body.remix_of ?? null }, viewer);
    return reply.status(201).send(lamp);
  });

  app.get(`${base}/:id`, async (req, reply) => {
    void reply.header("cache-control", "no-store");
    return getLamp(idOf(req), await viewerOf(req));
  });

  app.put(`${base}/:id`, async (req) => updateLamp(idOf(req), parse(updateBody, req.body), await publisher(req)));

  app.delete(`${base}/:id`, async (req, reply) => {
    await deleteLamp(idOf(req), await signedIn(req));
    return reply.status(204).send();
  });

  app.put(`${base}/:id/rating`, async (req) => {
    const body = parse(z.object({ stars: z.number().int().min(1).max(5) }), req.body);
    return rateLamp(idOf(req), body.stars, await publisher(req));
  });

  app.delete(`${base}/:id/rating`, async (req) => rateLamp(idOf(req), null, await signedIn(req)));

  app.put(`${base}/:id/preview`, async (req) => {
    if (!Buffer.isBuffer(req.body)) throw new HttpError(415, "lamp.preview_invalid");
    return savePreview(idOf(req), req.body, await signedIn(req));
  });

  app.get(`${base}/:id/preview`, async (req, reply) => {
    const lamp = await lampForDownload(idOf(req), await viewerOf(req));
    const file = lamp.previewFile ? join(previewDir(), lamp.previewFile) : "";
    if (!file || !existsSync(file)) throw new HttpError(404, "lamp.no_preview");
    const type = PREVIEW_CONTENT_TYPES[extname(file).slice(1)] ?? "application/octet-stream";
    // Die URL trägt die Version (?v=…); öffentliche Bilder dürfen Browser und nginx lange halten.
    void reply.header("cache-control", lamp.isPublic ? "public, max-age=604800" : "private, max-age=604800");
    return reply.type(type).send(createReadStream(file));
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


