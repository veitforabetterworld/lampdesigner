import { errorTexts } from "./i18n";

/**
 * Unser Satz je Server-Code (apps/api) und Feldnamen der Formulare. Allgemeine Codes (offline, 5xx, Validierung,
 * nicht gefunden, zu viele Versuche, auth.*, settings.*) bringt @veit/react-i18n mit.
 */
export const { errorText, codeText } = errorTexts({
  codes: {
    too_large: "errTooLarge",
    "lamp.not_found": "errLampNotFound",
    "lamp.not_owner": "errNotOwner",
    "lamp.rate_own": "errRateOwn",
    "lamp.rate_private": "errRatePrivate",
    "lamp.preview_invalid": "errPreview",
    // Vorschaubild-Route von @veit/file-storage: kein PNG/JPEG/WebP oder zu klein (415).
    invalid_image: "errPreview",
    "lamp.too_complex": "errTooComplex",
  },
  fields: {
    name: "fieldName",
    params: "fieldParams",
    visibility: "fieldVisibility",
  },
});

export { veitErrorDetail as errorDetail } from "@veit/react-i18n";
