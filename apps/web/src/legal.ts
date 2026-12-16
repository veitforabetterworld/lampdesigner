/**
 * Betreiber und Rechtstexte. Das Impressum steht zentral bei plenivo.de und gilt für alle Dienste; die
 * Datenschutzerklärung des Lampdesigners ist die Seite /datenschutz (pages/PrivacyPage.tsx).
 */

/** Verantwortlicher im Sinne der DSGVO und Anbieter. */
export const OPERATOR = {
  name: "Veit Götz", // i18n-ignore: Eigenname des Betreibers
  street: "An der Aurach 45", // i18n-ignore: Anschrift des Betreibers
  city: "91074 Herzogenaurach", // i18n-ignore: Anschrift des Betreibers
  email: "plenivo.gmbh@gmail.com", // i18n-ignore: Kontaktadresse des Betreibers
} as const;

/** Zentrales Impressum für alle Dienste und Domains. */
export const IMPRINT_URL = "https://plenivo.de/impressum";

/** Angaben zum zentralen Konto (account.plenivo.de). */
export const ACCOUNT_PRIVACY_URL = "https://plenivo.de/datenschutz#konto";

/** Öffentliche Route der Datenschutzerklärung. */
export const PRIVACY_PATH = "/datenschutz";
