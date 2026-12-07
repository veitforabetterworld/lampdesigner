# Lampdesigner

Lampenschirme für den 3D-Drucker im Browser entwerfen: Wellen, Löcher und Kreise aus Lampen, große 3D-Ansicht,
Galerie mit Bewertungen und Remix, Download als binäres STL. Neuauflage des PHP-Lampdesigners von 2016–2020
(lampdesigner.veitgoetz.de) in TypeScript, React und PostgreSQL auf dem [veit-framework](https://github.com/veitforabetterworld/veit-framework).

## Aufbau

| Ordner | Inhalt |
|---|---|
| `packages/lamp` | Geometrie (Port von `vase_lib.php`), Parameter-Schema (zod), binäres STL (Port von `stl_lib.php`), Leser für PHP-`serialize()` und Übernahme des Altbestands. Läuft im Browser und in der API. |
| `apps/api` | Fastify-API unter `/v1` (nginx reicht `/api/` ohne Präfix durch): Konten (`@veit/auth-server`), Lampen, Bewertungen, Remix, Vorschaubilder, STL, Adminbereich. drizzle-Schema in `src/db/schema.ts`, Migrationen über `veit-db-migrate`. |
| `apps/api/seed` | Der Altbestand: `legacy-lamps.json` (nur Geometrie, Zeitpunkt, Name, Sterne) und die alten Vorschaubilder. |
| `apps/web` | React/Vite: Galerie, Lampe in 3D (three.js, `features/viewer`), Editor (`features/editor`), eigene Lampen, Konto, Admin. Eigenes Theme in `src/brand.css` auf dem Theme-System des Frameworks, hell und dunkel. |
| `deploy` | `release.conf`, pm2-Ökosystem, Instanz-Vorlage, nginx-Vorlage für `release.sh` des Frameworks. |
| `veit-framework` | Git-Submodul (Branch `development`). |

### Geometrie

`packages/lamp/src/geometry.ts` rechnet wie die PHP-Klasse `vase`: Punkte über `getXYZ()` aus Radius-, Drehungs-,
Stauchungs- und Versatz-Modulationen, Raster mit runden Löchern (`makeWeb`), Kuppeln (`makeDome`), Kreise aus Lampen.
Dreiecke und Reihenfolge sind dieselben wie in `renderSurface()` mit `splitX = splitY = 1`. Abweichungen, wo PHP und
die alte JS-Vorschau sich widersprachen, sind im Kopf der Datei beschrieben (lineare Welle, Rundung, Naht-Doppelwand).
Das STL bekommt bei Wandstärke 0 eine Mindestwand von 0,6 mm, damit die Hülle geschlossen ist; die Tests prüfen
geschlossene, nach außen orientierte Hüllen.

Die Parameter stehen als geprüftes JSON (`lampParamsSchema`) in `lamps.params`. Modulationen sind ein Baum (statt der
Namen und Verweise des alten Objekts).

### Altbestand

`pnpm import:legacy "<alter Ordner>/vases"` liest die serialisierten PHP-Objekte ohne PHP und schreibt den Seed. Die
Code-Migration `0001_admin_and_legacy_lamps` übernimmt die Lampen beim ersten Deploy als öffentliche Lampen mit altem
Zeitstempel und Bewertungen. Sie gehören dem ersten Admin oder, bei leerer Datenbank, einem Konto „Lampdesigner“
(`altbestand@lampdesigner.invalid`) ohne Passwort, das sich nie anmelden kann. Ein Eintrag ohne Höhe und Radius (ohne Form gespeichert)
fällt weg.

## Konten

Angemeldet wird über das zentrale Konto auf `account.plenivo.de` (Single Sign-on, `veit-framework/docs/sso.md`).
Name, E-Mail, Profilbild und Passwort verwaltet jede Person dort; Admin ist, wer im Projekt „lampdesigner“ die Rolle
`admin` hat. Der Lampdesigner ist offen: jedes Konto darf rein. Nur im Notfall schaltet `LOCAL_LOGIN=1` (Instanz-Datei)
die lokale Anmeldung mit Passwort wieder ein.

## Entwicklung

```bash
git clone -b development --recurse-submodules https://github.com/veitforabetterworld/lampdesigner.git
pnpm install
pnpm build:deps
cp .env.example .env        # DATABASE_URL, CREDENTIALS_KEY, SSO_ISSUER, SSO_CLIENT_ID, SSO_CLIENT_SECRET
pnpm --filter @lampdesigner/api db:migrate
pnpm dev:api                # http://127.0.0.1:3060
pnpm dev:web                # http://localhost:5293
```

Geprüft wird lokal mit Git-Hooks aus `.githooks` (`pnpm install` installiert sie):

- vor dem Commit (etwa 12 s): `pnpm typecheck` (mit no-custom-css, Farb- und Theme-Prüfung, i18n, Seitengröße),
  `pnpm lint`, `pnpm check:secrets`, `pnpm test` (Geometrie, Altbestand, API);
- vor dem Push (etwa 15 s): `pnpm build`, `pnpm test`, drizzle-Schema gegen Migrationen, `pnpm check:submodules`
  (bei Push auf `development` oder `deploy` muss veit-framework auf `origin/development` zeigen).

Die API-Verträge laufen nur, wenn `DATABASE_URL` auf eine Datenbank zeigt, deren Name auf `_test` endet. Die CI läuft
nur für Pull Requests und auf Knopfdruck; sie testet zusätzlich die API-Verträge gegen Postgres, die Migrationen
(`scripts/ci/test-migrations.sh`), einen echten Durchlauf von `release.sh` (`scripts/ci/test-release.sh`) und
`pnpm check:audit`.

## Deploy

Produktion auf dem Pi, Instanz `lampdesigner` (`lampdesigner.veitgoetz.de`, Port 3060): Push auf `deploy`
(Fast-Forward von `development`) startet `.github/workflows/deploy.yml` mit dem Environment `pi`. Gebaut wird in der
CI, auf dem Pi läuft `veit-framework/scripts/deploy/release.sh` mit `deploy/release.conf` (Sicherung, Migration,
pm2, Health-Check `/v1/health/ready`, Rollback). Auf dem Pi:

- `/etc/veit/lampdesigner/instance.env` (Vorlage `deploy/instances/lampdesigner.env.example`)
- `STATE_DIR/env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (Namen wie plenivo,
  optional `SMTP_URL`, `SMTP_TLS_REJECT_UNAUTHORIZED`), `PUBLIC_URL`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`
- `STATE_DIR/keys/master.key`
- `STATE_DIR/storage/previews`: Vorschaubilder (gesichert mit `storage/`)

## Lizenz

[PolyForm Noncommercial 1.0.0](LICENSE): frei nutzbar, veränderbar und weitergebbar, aber nur nicht kommerziell.
