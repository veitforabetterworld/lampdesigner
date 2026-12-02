export type UiLocale = "de" | "en";

let active: UiLocale = "de";

export function getActiveLocale(): UiLocale {
  return active;
}

export function setActiveLocale(locale: UiLocale): void {
  active = locale;
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

/** Gespeicherte Wahl, sonst die Sprache des Browsers (Deutsch für de-*, sonst Englisch). */
export function readStoredLocale(): UiLocale {
  try {
    const stored = localStorage.getItem("lampdesigner-locale");
    if (stored === "de" || stored === "en") return stored;
  } catch {
    /* ohne Speicher: Browser-Sprache */
  }
  if (typeof navigator === "undefined") return "de";
  return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
}

export function storeLocale(locale: UiLocale): void {
  try {
    localStorage.setItem("lampdesigner-locale", locale);
  } catch {
    /* privates Fenster */
  }
}
