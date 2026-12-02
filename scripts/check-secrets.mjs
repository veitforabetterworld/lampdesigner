import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Keine Zugangsdaten im Git: .env-Dateien, Schlüssel, Zertifikate, Admin-Passwort.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runner = join(root, "veit-framework/scripts/check-no-tracked-secrets.mjs");
const result = spawnSync(
  process.execPath,
  [
    runner,
    "--name-re",
    "(^|/)\.env($|\.)",
    "--name-re",
    "(^|/)id_(rsa|ed25519)($|\.)",
    "--name-re",
    "\.(pem|p12|pfx|keystore|jks|key)$",
    "--name-re",
    "(^|/)credentials\.(json|ya?ml)$",
    "--name-re",
    "(^|/)admin-initial-password$",
  ],
  { stdio: "inherit", cwd: root },
);
process.exit(result.status ?? 1);
