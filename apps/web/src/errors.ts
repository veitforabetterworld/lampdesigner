import { VeitApiError, veitAuthErrorText, veitAuthT } from "@veit/react-auth";
import type { MessageKey } from "./i18n/de";
import { getActiveLocale } from "./i18n/locale";
import { tr, trFormat } from "./i18n/translate";

/** Unser Satz je Server-Code (apps/api). */
const CODE_KEY: Record<string, MessageKey> = {
  internal: "errInternal",
  validation: "errValidation",
  not_found: "errNotFound",
  too_large: "errTooLarge",
  rate_limited: "errRateLimited",
  "lamp.not_found": "errLampNotFound",
  "lamp.not_owner": "errNotOwner",
  "lamp.rate_own": "errRateOwn",
  "lamp.rate_private": "errRatePrivate",
  "lamp.preview_invalid": "errPreview",
  "lamp.too_complex": "errTooComplex",
  "account.unverified": "errUnverified",
  "admin.required": "errAdminRequired",
  "account.delete_self": "errDeleteSelf",
  "account.admin_self": "errAdminSelf",
  "settings.smtp_missing": "errSmtpMissing",
  "settings.test_mail_failed": "errTestMailFailed",
  "settings.body_invalid": "errSettingsInvalid",
  "settings.value_invalid": "errSettingsInvalid",
};

/** Feldnamen der Formulare, wie der Server sie meldet. */
const FIELD_KEY: Record<string, MessageKey> = {
  name: "fieldName",
  params: "fieldParams",
  visibility: "fieldVisibility",
};

/** Der Satz zu einem Server-Code. Codes des Auth-Servers bringen ihre eigenen Texte mit. */
export function codeText(code: string): string {
  const key = CODE_KEY[code];
  if (key) return tr(key);
  if (code.startsWith("auth.")) {
    return veitAuthErrorText({ code }, veitAuthT(getActiveLocale(), { internal: tr("errInternal") }));
  }
  if (/^http_5\d\d$/.test(code)) return tr("errServerUnavailable");
  return tr("errInternal");
}

/** Ein lesbarer Satz für alles, was eine Anfrage werfen kann; nie der rohe Code. */
export function errorText(error: unknown): string {
  if (error instanceof VeitApiError && error.code === "validation" && error.fields?.length) {
    const fields = error.fields.map((field) => (FIELD_KEY[field] ? tr(FIELD_KEY[field]) : field));
    return trFormat("errValidationFields", { fields: fields.join(", ") });
  }
  if (error instanceof VeitApiError) return codeText(error.code);
  // fetch wirft TypeError, wenn der Server gar nicht erreichbar ist.
  if (error instanceof TypeError) return tr("errOffline");
  return tr("errInternal");
}

/** Das technische Detail hinter einem Fehler (z. B. die Antwort des Mailservers); leer, wenn es keins gibt. */
export function errorDetail(error: unknown): string {
  return error instanceof VeitApiError ? (error.detail ?? "") : "";
}
