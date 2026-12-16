import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lampParamsSchema, type LampParams } from "@lampdesigner/lamp";
import { pool } from "./db/client.js";
import { HttpError } from "./http.js";
import { previewDir } from "./paths.js";

/**
 * Lampen: Galerie, eigene Lampen, Bearbeiten, Bewertungen, Remix, Vorschaubilder. SQL direkt über den Pool, weil die
 * Listen Bewertungen und Autor in einer Abfrage zusammenführen.
 */

export type Viewer = { id: string; isAdmin: boolean } | null;

export type Visibility = "public" | "private";

/** Eine Lampe in Listen (ohne Parameter). */
export type LampSummary = {
  id: string;
  name: string;
  visibility: Visibility;
  hidden: boolean;
  created_at: string;
  updated_at: string;
  /** Nur der Anzeigename (Vorname + Initial); die interne Konto-ID bleibt auf dem Server. */
  author: { name: string };
  is_own: boolean;
  rating: { average: number | null; count: number };
  my_rating: number | null;
  preview_url: string | null;
  remix_of: { id: string | null; name: string; available: boolean } | null;
  legacy: boolean;
  color: string;
};

export type LampDetail = LampSummary & { params: LampParams };

type Row = {
  id: string;
  user_id: string;
  name: string;
  visibility: Visibility;
  hidden_at: Date | null;
  created_at: Date;
  updated_at: Date;
  first_name: string;
  last_name: string;
  rating_avg: string | null;
  rating_count: number;
  my_rating: number | null;
  preview_file: string | null;
  remix_of: string | null;
  remix_of_name: string | null;
  remix_available: boolean | null;
  legacy_id: string | null;
  color: string | null;
  params?: LampParams;
};

const SELECT = (withParams: boolean, extra = "") => `
  SELECT l.id::text, l.user_id::text, l.name, l.visibility, l.hidden_at, l.created_at, l.updated_at,
         u.first_name, u.last_name,
         r.avg::text AS rating_avg, coalesce(r.count, 0)::int AS rating_count,
         (SELECT stars FROM lamp_ratings m WHERE m.lamp_id = l.id AND m.user_id = $1::bigint) AS my_rating,
         l.preview_file, l.remix_of::text, l.remix_of_name,
         (src.id IS NOT NULL AND src.visibility = 'public' AND src.hidden_at IS NULL) AS remix_available,
         l.legacy_id, l.params->>'color' AS color
         ${withParams ? ", l.params" : ""}${extra ? `, ${extra}` : ""}
  FROM lamps l
  JOIN users u ON u.id = l.user_id
  LEFT JOIN (SELECT lamp_id, avg(stars) AS avg, count(*) AS count FROM lamp_ratings GROUP BY lamp_id) r ON r.lamp_id = l.id
  LEFT JOIN lamps src ON src.id = l.remix_of`;

/** Vorname und erster Buchstabe des Nachnamens (keine vollen Namen in der Galerie). */
export function displayName(first: string, last: string): string {
  const initial = last.trim() ? ` ${last.trim()[0]}.` : "";
  return `${first.trim()}${initial}`.trim();
}

/**
 * Version in der Bild-URL (?v=…): Zeitpunkt der letzten Änderung und Zufallsteil des Dateinamens. Ein neues Bild ohne
 * geänderte Lampe (Neuexport, apps/api/src/previews.ts) bekommt so trotzdem eine neue URL am langen Browser-Cache vorbei.
 */
export function previewVersion(updatedAt: Date, previewFile: string): string {
  const stem = previewFile.replace(/\.[^.]+$/, "");
  return `${updatedAt.getTime().toString(36)}${stem.slice(stem.lastIndexOf("-"))}`;
}

function toSummary(row: Row, viewer: Viewer): LampSummary {
  return {
    id: row.id,
    name: row.name,
    visibility: row.visibility,
    hidden: row.hidden_at !== null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
    author: { name: displayName(row.first_name, row.last_name) },
    is_own: viewer?.id === row.user_id,
    rating: { average: row.rating_avg === null ? null : Math.round(Number(row.rating_avg) * 10) / 10, count: row.rating_count },
    my_rating: row.my_rating,
    preview_url: row.preview_file ? `/api/v1/lamps/${row.id}/preview?v=${previewVersion(row.updated_at, row.preview_file)}` : null,
    remix_of: row.remix_of_name
      ? { id: row.remix_available ? row.remix_of : null, name: row.remix_of_name, available: row.remix_available === true }
      : null,
    legacy: row.legacy_id !== null,
    color: row.color ?? "#eeeeee",
  };
}

/** Darf der Betrachter die Lampe sehen? Öffentlich und nicht ausgeblendet, sonst nur Besitzer und Admins. */
export function canView(row: { user_id: string; visibility: Visibility; hidden_at: Date | null }, viewer: Viewer): boolean {
  if (row.visibility === "public" && row.hidden_at === null) return true;
  return viewer !== null && (viewer.isAdmin || viewer.id === row.user_id);
}

export type ListQuery = {
  scope: "gallery" | "mine" | "all";
  sort: "new" | "top" | "old";
  q: string;
  /** Eigene Lampen und Admin: nach Sichtbarkeit filtern (die Galerie zeigt immer nur öffentliche). */
  visibility?: Visibility;
  /** Eigene Lampen und Admin: nur ausgeblendete (`true`) bzw. nur nicht ausgeblendete (`false`). */
  hidden?: boolean;
  limit: number;
  offset: number;
};

const ORDER: Record<ListQuery["sort"], string> = {
  new: "l.created_at DESC, l.id",
  old: "l.created_at ASC, l.id",
  top: "coalesce(r.avg, 0) DESC, coalesce(r.count, 0) DESC, l.created_at DESC, l.id",
};

export async function listLamps(query: ListQuery, viewer: Viewer): Promise<{ lamps: LampSummary[]; total: number }> {
  const where: string[] = [];
  const params: unknown[] = [viewer?.id ?? null];
  if (query.scope === "gallery") where.push("l.visibility = 'public' AND l.hidden_at IS NULL");
  else if (query.scope === "mine") {
    if (!viewer) throw new HttpError(401, "auth.unauthenticated");
    params.push(viewer.id);
    where.push(`l.user_id = $${params.length}::bigint`);
  } else if (!viewer?.isAdmin) throw new HttpError(403, "auth.admin_required");
  if (query.scope !== "gallery") {
    if (query.visibility) {
      params.push(query.visibility);
      where.push(`l.visibility = $${params.length}`);
    }
    if (query.hidden !== undefined) where.push(query.hidden ? "l.hidden_at IS NOT NULL" : "l.hidden_at IS NULL");
  }
  if (query.q.trim()) {
    params.push(`%${query.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(l.name ILIKE $${params.length} OR u.first_name ILIKE $${params.length})`);
  }
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  params.push(query.limit, query.offset);
  const rows = await pool.query<Row & { total_count: number }>(
    `${SELECT(false, "count(*) OVER ()::int AS total_count")} ${filter} ORDER BY ${ORDER[query.sort]} LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  // Gesamtzahl aus der Fensterfunktion; hinter der letzten Seite (keine Zeilen) bleibt nur der Versatz.
  const total = rows.rows[0]?.total_count ?? (query.offset > 0 ? query.offset : 0);
  return { lamps: rows.rows.map((row) => toSummary(row, viewer)), total };
}

async function rowById(id: string, viewer: Viewer, withParams = true): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "lamp.not_found");
  const result = await pool.query<Row>(`${SELECT(withParams)} WHERE l.id = $2`, [viewer?.id ?? null, id]);
  const row = result.rows[0];
  if (!row || !canView(row, viewer)) throw new HttpError(404, "lamp.not_found");
  return row;
}

export async function getLamp(id: string, viewer: Viewer): Promise<LampDetail> {
  const row = await rowById(id, viewer);
  return { ...toSummary(row, viewer), params: lampParamsSchema.parse(row.params) };
}

/** Name, Parameter und Sichtbarkeit einer sichtbaren Lampe (STL, Vorschau). */
export async function lampForDownload(id: string, viewer: Viewer): Promise<{ name: string; params: LampParams; previewFile: string | null; isPublic: boolean }> {
  const row = await rowById(id, viewer);
  return {
    name: row.name,
    params: lampParamsSchema.parse(row.params),
    previewFile: row.preview_file,
    isPublic: row.visibility === "public" && row.hidden_at === null,
  };
}

export type LampInput = { name: string; params: LampParams; visibility: Visibility; remix_of?: string | null };

export async function createLamp(userId: string, input: LampInput, viewer: Viewer): Promise<LampDetail> {
  let remixName: string | null = null;
  let remixId: string | null = null;
  if (input.remix_of) {
    const source = await rowById(input.remix_of, viewer, false).catch(() => null);
    // Remix nur von öffentlichen Lampen (oder eigenen).
    if (!source || !(source.visibility === "public" && source.hidden_at === null) && source.user_id !== userId) {
      throw new HttpError(404, "lamp.not_found");
    }
    remixId = source.id;
    remixName = source.name;
  }
  const result = await pool.query<{ id: string }>(
    `INSERT INTO lamps (user_id, name, params, visibility, remix_of, remix_of_name)
     VALUES ($1, $2, $3::jsonb, $4, $5, $6) RETURNING id::text`,
    [userId, input.name, JSON.stringify(input.params), input.visibility, remixId, remixName],
  );
  return getLamp(result.rows[0].id, viewer);
}

async function ownRow(id: string, viewer: Viewer): Promise<Row> {
  if (!viewer) throw new HttpError(401, "auth.unauthenticated");
  const row = await rowById(id, viewer, false);
  if (row.user_id !== viewer.id) throw new HttpError(403, "lamp.not_owner");
  return row;
}

export async function updateLamp(id: string, patch: Partial<LampInput>, viewer: Viewer): Promise<LampDetail> {
  await ownRow(id, viewer);
  const sets: string[] = [];
  const params: unknown[] = [id];
  if (patch.name !== undefined) {
    params.push(patch.name);
    sets.push(`name = $${params.length}`);
  }
  if (patch.params !== undefined) {
    params.push(JSON.stringify(patch.params));
    sets.push(`params = $${params.length}::jsonb`);
  }
  if (patch.visibility !== undefined) {
    params.push(patch.visibility);
    sets.push(`visibility = $${params.length}`);
  }
  if (sets.length) await pool.query(`UPDATE lamps SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $1`, params);
  return getLamp(id, viewer);
}

export async function deleteLamp(id: string, viewer: Viewer): Promise<void> {
  if (!viewer) throw new HttpError(401, "auth.unauthenticated");
  const row = await rowById(id, viewer, false);
  if (row.user_id !== viewer.id && !viewer.isAdmin) throw new HttpError(403, "lamp.not_owner");
  await pool.query("DELETE FROM lamps WHERE id = $1", [id]);
  if (row.preview_file) rmSync(join(previewDir(), row.preview_file), { force: true });
}

/**
 * Löscht alle Lampen eines Kontos samt Vorschaubildern (vor dem Löschen des Kontos, AuthService.beforeDeleteUser).
 * Die Zeilen fielen sonst per ON DELETE CASCADE weg, die Bilddateien blieben aber im Speicher liegen. Bewertungen
 * des Kontos löscht die Datenbank (ON DELETE CASCADE); Remixe anderer behalten nur den Namen der Vorlage.
 */
export async function deleteLampsOfUser(userId: string): Promise<number> {
  const { rows } = await pool.query<{ preview_file: string | null }>(
    "DELETE FROM lamps WHERE user_id = $1::bigint RETURNING preview_file",
    [userId],
  );
  for (const row of rows) if (row.preview_file) rmSync(join(previewDir(), row.preview_file), { force: true });
  return rows.length;
}

export async function setHidden(id: string, hidden: boolean, viewer: Viewer): Promise<LampDetail> {
  if (!viewer?.isAdmin) throw new HttpError(403, "auth.admin_required");
  await rowById(id, viewer, false);
  await pool.query("UPDATE lamps SET hidden_at = CASE WHEN $2 THEN coalesce(hidden_at, NOW()) ELSE NULL END WHERE id = $1", [id, hidden]);
  return getLamp(id, viewer);
}

export async function rateLamp(id: string, stars: number | null, viewer: Viewer): Promise<LampDetail> {
  if (!viewer) throw new HttpError(401, "auth.unauthenticated");
  const row = await rowById(id, viewer, false);
  if (!(row.visibility === "public" && row.hidden_at === null)) throw new HttpError(400, "lamp.rate_private");
  if (row.user_id === viewer.id) throw new HttpError(400, "lamp.rate_own");
  if (stars === null) {
    await pool.query("DELETE FROM lamp_ratings WHERE lamp_id = $1 AND user_id = $2", [id, viewer.id]);
  } else {
    await pool.query(
      `INSERT INTO lamp_ratings (lamp_id, user_id, stars) VALUES ($1, $2, $3)
       ON CONFLICT (lamp_id, user_id) DO UPDATE SET stars = EXCLUDED.stars, updated_at = NOW()`,
      [id, viewer.id, stars],
    );
  }
  return getLamp(id, viewer);
}

const IMAGE_TYPES: Array<{ ext: string; magic: Array<[offset: number, bytes: number[]]> }> = [
  { ext: "png", magic: [[0, [0x89, 0x50, 0x4e, 0x47]]] },
  { ext: "jpg", magic: [[0, [0xff, 0xd8, 0xff]]] },
  // RIFF....WEBP
  { ext: "webp", magic: [[0, [0x52, 0x49, 0x46, 0x46]], [8, [0x57, 0x45, 0x42, 0x50]]] },
];

/** Dateiendung eines Vorschaubilds nach seinen ersten Bytes (png, jpg, webp), sonst null. */
export function previewImageType(image: Buffer): string | null {
  if (image.length < 64) return null;
  const type = IMAGE_TYPES.find((t) => t.magic.every(([offset, bytes]) => bytes.every((byte, i) => image[offset + i] === byte)));
  return type?.ext ?? null;
}

/** Neuer Dateiname eines Vorschaubilds: Lampen-ID, Zufallsteil (Version in der URL), Endung. */
export function previewFileName(id: string, ext: string): string {
  return `${id}-${randomBytes(4).toString("hex")}.${ext}`;
}

export const PREVIEW_CONTENT_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

/** Neues Vorschaubild (aus dem Canvas des Browsers); das alte wird gelöscht. */
export async function savePreview(id: string, image: Buffer, viewer: Viewer): Promise<LampDetail> {
  const row = await ownRow(id, viewer);
  const ext = previewImageType(image);
  if (!ext) throw new HttpError(400, "lamp.preview_invalid");
  const dir = previewDir();
  mkdirSync(dir, { recursive: true });
  const file = previewFileName(id, ext);
  writeFileSync(join(dir, file), image);
  await pool.query("UPDATE lamps SET preview_file = $2, updated_at = NOW() WHERE id = $1", [id, file]);
  if (row.preview_file && row.preview_file !== file) rmSync(join(dir, row.preview_file), { force: true });
  return getLamp(id, viewer);
}
