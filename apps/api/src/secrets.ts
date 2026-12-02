import { createSecretBox, loadMasterKey } from "@veit/secret-box";
import "./env.js";

/**
 * Geheimnisse in der Datenbank (@veit/secret-box, `enc1:`). Der Hauptschlüssel liegt auf dem Host als Datei
 * STATE_DIR/keys/master.key (Rechte 600, Ordner 700), nicht in der Datenbank. Ohne STATE_DIR (lokal, Tests) gilt
 * CREDENTIALS_KEY aus der Umgebung. Ohne Schlüssel startet die API nicht.
 */
export const CREDENTIALS_CONTEXT = "lampdesigner-credentials";
/** TOTP-Geheimnisse in users; Schlüsselmaterial ist die erzeugte Einstellung auth_mfa_key. */
export const MFA_TOTP_CONTEXT = "lampdesigner-mfa-totp";

let cached: string | null = null;

/** Der Hauptschlüssel; wirft mit verständlicher Meldung, wenn er fehlt oder die Datei zu offen ist. */
export function credentialsKey(): string {
  if (cached !== null) return cached;
  if (process.env.STATE_DIR || process.env.VEIT_MASTER_KEY_FILE) {
    cached = loadMasterKey();
  } else {
    const key = process.env.CREDENTIALS_KEY?.trim() ?? "";
    if (!key) throw new Error("Hauptschlüssel fehlt: STATE_DIR/keys/master.key (Host) bzw. CREDENTIALS_KEY in .env (lokal)");
    cached = key;
  }
  return cached;
}

export const credentialsBox = createSecretBox({ key: credentialsKey, context: CREDENTIALS_CONTEXT });
