import { LocalFileStorage, sniffImageMime, type FileStorage } from "@veit/file-storage";
import { RAW_IMAGE_MIME, RAW_IMAGE_MIN_BYTES } from "@veit/file-storage/fastify";
import { storageDir } from "./paths.js";

/**
 * Dateispeicher (@veit/file-storage) unter {@link storageDir}. Vorschaubilder liegen unter dem Schlüssel
 * `previews/<datei>`; `lamps.preview_file` enthält wie bisher nur `<datei>` (ältere `<lampe>-<zufall>.<ext>` bzw.
 * `<lampe>.jpg` aus dem Altbestand, neue `<uuid>.<ext>`), daher keine Umstellung der Daten.
 */
export function fileStorage(): FileStorage {
  return new LocalFileStorage(storageDir());
}

const PREVIEW_PREFIX = "previews/";

/** Schlüssel im Speicher zu `lamps.preview_file`. */
export function previewKey(file: string): string {
  return `${PREVIEW_PREFIX}${file}`;
}

/** `lamps.preview_file` zu einem Schlüssel `previews/<datei>`. */
export function previewFileOfKey(key: string): string {
  if (!key.startsWith(PREVIEW_PREFIX) || key.slice(PREVIEW_PREFIX.length).includes("/")) throw new Error(`unexpected preview key ${key}`);
  return key.slice(PREVIEW_PREFIX.length);
}

/** MIME-Typ eines Vorschaubilds nach den Magic Bytes (PNG, JPEG, WebP, mindestens 64 Bytes) wie die Upload-Route; sonst null. */
export function previewImageMime(image: Buffer): string | null {
  if (image.length < RAW_IMAGE_MIN_BYTES) return null;
  const mime = sniffImageMime(image);
  return mime && RAW_IMAGE_MIME.has(mime) ? mime : null;
}
