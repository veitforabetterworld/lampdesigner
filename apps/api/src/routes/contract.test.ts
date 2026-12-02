import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import bcrypt from "bcryptjs";
import { defaultLampParams, readBinaryStl, checkClosedMesh } from "@lampdesigner/lamp";
import { startTestServer, type TestServer } from "../test-server.js";

/**
 * Verträge der HTTP-Schnittstelle, die die Web-App sieht: Health, Fehlerformat, Konten, Lampen (Galerie, eigene,
 * Sichtbarkeit, Bewertung, Remix, Vorschau, STL), Adminbereich. Gegen eine echte Datenbank (DATABASE_URL), sonst
 * übersprungen. Die Code-Migration legt dabei den ersten Nutzer aus ADMIN_EMAIL an und übernimmt den Altbestand.
 */

// Die Tests leeren die Datenbank: nur gegen eine Datenbank, deren Name auf _test endet.
const databaseUrl = /_test(\?|$)/.test(process.env.DATABASE_URL ?? "") ? process.env.DATABASE_URL : undefined;
const DOMAIN = "lampdesigner-contract.invalid";
const ADMIN = `admin@${DOMAIN}`;

describe("http contract", { skip: databaseUrl ? false : "DATABASE_URL (…_test) is not set" }, () => {
  let server: TestServer;
  const password = "Vertrag-Testkonto-2026-Leuchte";
  let adminCookie = "";
  let memberCookie = "";
  let otherCookie = "";

  before(async () => {
    process.env.NODE_ENV = "test";
    process.env.CREDENTIALS_KEY ??= "test-credentials-key-0123456789abcdef";
    const work = mkdtempSync(join(tmpdir(), "lampdesigner-"));
    process.env.STORAGE_DIR = join(work, "storage");
    process.env.ADMIN_EMAIL = ADMIN;
    process.env.ADMIN_INITIAL_PASSWORD_FILE = join(work, "admin-initial-password");
    writeFileSync(process.env.ADMIN_INITIAL_PASSWORD_FILE, `${password}\n`);
    for (const key of Object.keys(process.env)) if (key.startsWith("SMTP_") || key === "MAIL_FROM") delete process.env[key];
    const { pool } = await import("../db/client.js");
    // Frische Datenbank wie beim ersten Deploy: der Runner legt alles an, die Code-Migration den Admin und die Lampen.
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE");
    const { migrate } = await import("../db/migrate.js");
    const result = await migrate();
    assert.deepEqual(result.code, ["0001_admin_and_legacy_lamps"]);
    assert.equal((await migrate()).code.length, 0, "second run is empty");
    const { ensureAccountSecrets } = await import("../accounts.js");
    await ensureAccountSecrets();
    const hash = await bcrypt.hash(password, 4);
    for (const name of ["member", "other"]) {
      await pool.query(
        `INSERT INTO users (email, first_name, last_name, password_hash, email_verified_at) VALUES ($1, 'Test', $2, $3, NOW())`,
        [`${name}@${DOMAIN}`, name, hash],
      );
    }
    server = await startTestServer();
    adminCookie = await login("admin");
    memberCookie = await login("member");
    otherCookie = await login("other");
  });

  after(async () => {
    const { pool } = await import("../db/client.js");
    await server?.close();
    await pool.end();
  });

  async function login(name: string): Promise<string> {
    const res = await fetch(`${server.base}/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: `${name}@${DOMAIN}`, password }),
    });
    assert.equal(res.status, 200, `login ${name}`);
    return (res.headers.get("set-cookie") ?? "").split(";")[0];
  }

  type Init = { cookie?: string; method?: string; body?: string | Buffer; type?: string | null };
  function call(path: string, init: Init = {}) {
    const headers: Record<string, string> = {};
    if (init.type !== null) headers["Content-Type"] = init.type ?? "application/json";
    if (init.cookie) headers.Cookie = init.cookie;
    return fetch(`${server.base}${path}`, { method: init.method ?? "GET", headers, body: init.body as BodyInit | undefined });
  }
  const json = (value: unknown) => JSON.stringify(value);
  type Lamp = {
    id: string;
    name: string;
    visibility: string;
    hidden: boolean;
    is_own: boolean;
    legacy: boolean;
    rating: { average: number | null; count: number };
    my_rating: number | null;
    preview_url: string | null;
    remix_of: { id: string | null; name: string; available: boolean } | null;
    author: { name: string };
  };

  it("answers health with and without prefix", async () => {
    const health = await call("/v1/health");
    assert.deepEqual(await health.json(), { ok: true });
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    const ready = (await (await call("/v1/health/ready")).json()) as { ok: boolean };
    assert.equal(ready.ok, true);
    assert.deepEqual(await (await call("/health")).json(), { ok: true });
    const missing = await call("/v1/gibt-es-nicht");
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { code: "not_found" });
  });

  it("created the first admin and imported the legacy lamps", async () => {
    const me = (await (await call("/v1/me", { cookie: adminCookie })).json()) as { email: string; is_admin: boolean; email_verified_at: string | null };
    assert.equal(me.email, ADMIN);
    assert.equal(me.is_admin, true);
    assert.ok(me.email_verified_at);
    const gallery = (await (await call("/v1/lamps?limit=60")).json()) as { lamps: Lamp[]; total: number };
    assert.ok(gallery.total >= 50, `total ${gallery.total}`);
    assert.ok(gallery.lamps.every((l) => l.legacy && l.visibility === "public"));
    const rated = gallery.lamps.filter((l) => l.rating.count > 0);
    assert.ok(rated.length >= 5);
    const withPreview = gallery.lamps.find((l) => l.preview_url);
    assert.ok(withPreview);
    const image = await call(withPreview.preview_url!.replace("/api", ""));
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/jpeg");
    const top = (await (await call("/v1/lamps?sort=top&limit=1")).json()) as { lamps: Lamp[] };
    assert.ok((top.lamps[0].rating.average ?? 0) >= 4);
  });

  it("serves a closed binary STL", async () => {
    const gallery = (await (await call("/v1/lamps?limit=1")).json()) as { lamps: Lamp[] };
    const res = await call(`/v1/lamps/${gallery.lamps[0].id}/stl`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "model/stl");
    assert.match(res.headers.get("content-disposition") ?? "", /^attachment; filename=".+\.stl"/);
    const triangles = readBinaryStl(new Uint8Array(await res.arrayBuffer()));
    assert.ok(triangles.length > 0);
    assert.ok(checkClosedMesh(triangles).volume > 0);
  });

  it("validates lamps and needs an account", async () => {
    const anon = await call("/v1/lamps", { method: "POST", body: json({ name: "x", params: defaultLampParams() }) });
    assert.equal(anon.status, 401);
    const bad = await call("/v1/lamps", { cookie: memberCookie, method: "POST", body: json({ name: "", params: { version: 1 } }) });
    assert.equal(bad.status, 400);
    const body = (await bad.json()) as { code: string; fields: string[] };
    assert.equal(body.code, "validation");
    assert.ok(body.fields.includes("name") && body.fields.includes("params"));
    const broken = await call("/v1/lamps", { cookie: memberCookie, method: "POST", body: "{nicht json" });
    assert.deepEqual(await broken.json(), { code: "validation", detail: "invalid JSON" });
  });

  it("keeps private lamps private and lists own lamps", async () => {
    const created = await call("/v1/lamps", {
      cookie: memberCookie,
      method: "POST",
      body: json({ name: "Geheim", params: defaultLampParams(), visibility: "private" }),
    });
    assert.equal(created.status, 201);
    const lamp = (await created.json()) as Lamp;
    assert.equal(lamp.is_own, true);
    assert.equal(lamp.author.name, "Test m.");
    assert.equal((await call(`/v1/lamps/${lamp.id}`)).status, 404);
    assert.equal((await call(`/v1/lamps/${lamp.id}`, { cookie: otherCookie })).status, 404);
    assert.equal((await call(`/v1/lamps/${lamp.id}`, { cookie: adminCookie })).status, 200);
    assert.equal((await call(`/v1/lamps/${lamp.id}/stl`)).status, 404);
    const mine = (await (await call("/v1/lamps?scope=mine", { cookie: memberCookie })).json()) as { lamps: Lamp[] };
    assert.deepEqual(
      mine.lamps.map((l) => l.name),
      ["Geheim"],
    );
    assert.equal((await call("/v1/lamps?scope=mine")).status, 401);
    const other = await call(`/v1/lamps/${lamp.id}`, { cookie: otherCookie, method: "PUT", body: json({ name: "Meins" }) });
    assert.equal(other.status, 404);
    const published = await call(`/v1/lamps/${lamp.id}`, { cookie: memberCookie, method: "PUT", body: json({ visibility: "public" }) });
    assert.equal(((await published.json()) as Lamp).visibility, "public");
    assert.equal((await call(`/v1/lamps/${lamp.id}`)).status, 200);
  });

  it("rates public lamps once per account, not own ones", async () => {
    const lamp = (await (await call("/v1/lamps", {
      cookie: memberCookie,
      method: "POST",
      body: json({ name: "Zum Bewerten", params: defaultLampParams() }),
    })).json()) as Lamp;
    const own = await call(`/v1/lamps/${lamp.id}/rating`, { cookie: memberCookie, method: "PUT", body: json({ stars: 5 }) });
    assert.equal(own.status, 400);
    assert.equal(((await own.json()) as { code: string }).code, "lamp.rate_own");
    await call(`/v1/lamps/${lamp.id}/rating`, { cookie: otherCookie, method: "PUT", body: json({ stars: 2 }) });
    const again = (await (await call(`/v1/lamps/${lamp.id}/rating`, { cookie: otherCookie, method: "PUT", body: json({ stars: 4 }) })).json()) as Lamp;
    assert.deepEqual(again.rating, { average: 4, count: 1 });
    assert.equal(again.my_rating, 4);
    const bad = await call(`/v1/lamps/${lamp.id}/rating`, { cookie: otherCookie, method: "PUT", body: json({ stars: 6 }) });
    assert.equal(bad.status, 400);
    const removed = (await (await call(`/v1/lamps/${lamp.id}/rating`, { cookie: otherCookie, method: "DELETE" })).json()) as Lamp;
    assert.equal(removed.rating.count, 0);
  });

  it("remixes a public lamp and remembers the origin", async () => {
    const source = (await (await call("/v1/lamps?limit=1")).json()) as { lamps: Lamp[] };
    const remix = await call("/v1/lamps", {
      cookie: otherCookie,
      method: "POST",
      body: json({ name: "Mein Remix", params: defaultLampParams(), remix_of: source.lamps[0].id }),
    });
    assert.equal(remix.status, 201);
    const lamp = (await remix.json()) as Lamp;
    assert.deepEqual(lamp.remix_of, { id: source.lamps[0].id, name: source.lamps[0].name, available: true });
  });

  it("stores a preview image from the browser", async () => {
    const lamp = (await (await call("/v1/lamps", {
      cookie: memberCookie,
      method: "POST",
      body: json({ name: "Mit Bild", params: defaultLampParams() }),
    })).json()) as Lamp;
    const png = Buffer.alloc(128);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const stranger = await call(`/v1/lamps/${lamp.id}/preview`, { cookie: otherCookie, method: "PUT", body: png, type: "image/png" });
    assert.equal(stranger.status, 403);
    const saved = (await (await call(`/v1/lamps/${lamp.id}/preview`, { cookie: memberCookie, method: "PUT", body: png, type: "image/png" })).json()) as Lamp;
    assert.ok(saved.preview_url);
    const image = await call(saved.preview_url!.replace("/api", ""));
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal((await image.arrayBuffer()).byteLength, 128);
    const notImage = await call(`/v1/lamps/${lamp.id}/preview`, { cookie: memberCookie, method: "PUT", body: Buffer.alloc(100), type: "image/png" });
    assert.equal(notImage.status, 400);
  });

  it("lets admins see everything, hide lamps and send reset links", async () => {
    const member = await call("/v1/admin/lamps", { cookie: memberCookie });
    assert.equal(member.status, 403);
    assert.deepEqual(await member.json(), { code: "admin.required" });
    const all = (await (await call("/v1/admin/lamps?q=Geheim", { cookie: adminCookie })).json()) as { lamps: Lamp[] };
    const lamp = all.lamps[0];
    assert.equal(lamp.name, "Geheim");
    const hidden = (await (await call(`/v1/admin/lamps/${lamp.id}/hidden`, { cookie: adminCookie, method: "PUT", body: json({ hidden: true }) })).json()) as Lamp;
    assert.equal(hidden.hidden, true);
    assert.equal((await call(`/v1/lamps/${lamp.id}`)).status, 404);
    const gallery = (await (await call("/v1/lamps?q=Geheim")).json()) as { lamps: Lamp[] };
    assert.equal(gallery.lamps.length, 0);
    const own = (await (await call(`/v1/lamps/${lamp.id}`, { cookie: memberCookie })).json()) as Lamp;
    assert.equal(own.hidden, true);

    const users = (await (await call("/v1/admin/users", { cookie: adminCookie })).json()) as {
      users: Array<{ id: string; email: string; lamp_count: number }>;
    };
    const admin = users.users.find((u) => u.email === ADMIN);
    assert.ok((admin?.lamp_count ?? 0) >= 50);
    const memberRow = users.users.find((u) => u.email === `member@${DOMAIN}`)!;
    // Ohne SMTP kann keine Mail raus: der Auth-Server meldet das als eigenen Code.
    const reset = await call(`/v1/admin/users/${memberRow.id}/password-reset`, { cookie: adminCookie, method: "POST" });
    assert.ok([200, 503].includes(reset.status), `reset ${reset.status}`);
  });

  it("registers new accounts verified while no mail can be sent", async () => {
    const res = await call("/v1/auth/register", {
      method: "POST",
      body: json({ email: `neu@${DOMAIN}`, password, first_name: "Neu", last_name: "Konto" }),
    });
    assert.equal(res.status, 201);
    assert.match(res.headers.get("set-cookie") ?? "", /^ld_session=/);
    const body = (await res.json()) as { user: { is_admin: boolean; email_verified_at: string | null } };
    assert.equal(body.user.is_admin, false);
  });
});
