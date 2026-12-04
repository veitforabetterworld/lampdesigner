import { errorTexts } from "./i18n";

/**
 * Unser Satz je Server-Code (apps/api) und Feldnamen der Formulare. Allgemeine Codes (offline, 5xx, Validierung,
 * nicht gefunden, zu viele Versuche, auth.*) bringt @veit/react-i18n mit.
 */
export const { errorText, codeText } = errorTexts({
  codes: {
    too_large: "errTooLarge",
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
  },
  fields: {
    name: "fieldName",
    params: "fieldParams",
    visibility: "fieldVisibility",
  },
});

export { veitErrorDetail as errorDetail } from "@veit/react-i18n";
