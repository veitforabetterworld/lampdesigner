import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

/**
 * Answered as `{ code, detail?, fields? }`. The code is a key the web words (apps/web/src/errors.ts);
 * detail is technical, fields name the inputs that failed validation. Die Routen der Framework-Pakete (Konten, Push,
 * Einstellungen) antworten in ihrem eigenen Format `{ error, code, … }`, wie bisher.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly detail = "",
    readonly fields: string[] = [],
  ) {
    super(detail || code);
  }
}

export function errorBody(error: HttpError) {
  return {
    code: error.code,
    ...(error.detail ? { detail: error.detail } : {}),
    ...(error.fields.length ? { fields: error.fields } : {}),
  };
}

/** Größte Vorschau in Byte (nginx lässt 2 MB durch). */
export const PREVIEW_MAX_BYTES = 1_800_000;

const INVALID_JSON = new Set(["FST_ERR_CTP_INVALID_JSON_BODY", "LD_INVALID_JSON"]);

/**
 * Fehler- und 404-Handler der App. HttpError → sein Status; kaputtes JSON → 400 validation; zu großer Body → 413;
 * alles ohne Code ist außerhalb des Logs nur "internal".
 */
export function registerErrorHandlers(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | HttpError | Error, req: FastifyRequest, reply: FastifyReply) => {
    if (error instanceof HttpError) return reply.status(error.status).send(errorBody(error));
    const fastifyError = error as FastifyError;
    if (fastifyError.code && INVALID_JSON.has(fastifyError.code)) {
      return reply.status(400).send({ code: "validation", detail: "invalid JSON" });
    }
    if (fastifyError.code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      return reply.status(413).send({ code: "too_large", detail: "request body too large" });
    }
    req.log.error({ err: error }, "request failed");
    console.error(error);
    return reply.status(500).send({ code: "internal" });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ code: "not_found" }));
}

/**
 * Bodies wie in den anderen Projekten (tracker): JSON wird gelesen, ein leerer Body ist `{}`, andere Content-Types ergeben
 * `{}` (die Prüfung der Route meldet dann die fehlenden Felder).
 */
export function registerBodyParsers(app: FastifyInstance): void {
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_req, body, done) => {
    const text = String(body);
    if (text.trim() === "") {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(text));
    } catch {
      const error = new Error("invalid JSON") as FastifyError;
      error.code = "LD_INVALID_JSON";
      error.statusCode = 400;
      done(error, undefined);
    }
  });
  // Vorschaubilder kommen roh (PUT /lamps/:id/preview), höchstens PREVIEW_MAX_BYTES.
  app.addContentTypeParser(["image/png", "image/jpeg", "image/webp"], { parseAs: "buffer", bodyLimit: PREVIEW_MAX_BYTES }, (_req, body, done) =>
    done(null, body),
  );
  app.removeContentTypeParser("text/plain");
  app.addContentTypeParser("*", (_req, payload, done) => {
    payload.resume();
    payload.on("end", () => done(null, {}));
    payload.on("error", (error) => done(error, undefined));
  });
}

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issues = result.error.issues;
    throw new HttpError(
      400,
      "validation",
      issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      [...new Set(issues.map((i) => String(i.path[0] ?? "")).filter(Boolean))],
    );
  }
  return result.data;
}
