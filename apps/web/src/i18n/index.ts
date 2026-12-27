import { createVeitI18n } from "@veit/react-i18n";
import { aliases } from "./aliases";
import { de } from "./de";
import { en } from "./en";

export type { MessageKey } from "./de";

/** Sprache der App aus @veit/react-i18n; die Kataloge de/en sind die Daten der App. */
export const { I18nProvider, useI18n, tr, trFormat, errorTexts, getActiveLocale, getBaseLocale } = createVeitI18n({
  app: "lampdesigner",
  catalogs: { de, en },
  aliases,
  legacyStorageKeys: ["lampdesigner-locale"],
});
