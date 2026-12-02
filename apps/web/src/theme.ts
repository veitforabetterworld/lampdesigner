/**
 * Hell/Dunkel: folgt der Systemeinstellung, bis man im Kopf umschaltet (dann gespeichert). Das Framework-Theme kennt
 * dunkel als Standard und hell über data-theme="light" am <html>; src/brand.css setzt beide Paletten.
 */
export type ThemeChoice = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const KEY = "lampdesigner-theme";
const query = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null);

export function readThemeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function storeThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* privates Fenster: nur für diese Sitzung */
  }
}

export function resolveTheme(choice: ThemeChoice): ResolvedTheme {
  if (choice !== "system") return choice;
  return query()?.matches ? "light" : "dark";
}

/** Setzt das Theme am Dokument (data-theme, color-scheme, theme-color). */
export function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement;
  if (theme === "light") root.setAttribute("data-theme", "light");
  else root.setAttribute("data-theme", "dark");
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#f6f1e9" : "#16120f");
}

/** Ruft `onChange` bei einer Änderung der Systemeinstellung. */
export function watchSystemTheme(onChange: () => void): () => void {
  const q = query();
  if (!q) return () => undefined;
  q.addEventListener("change", onChange);
  return () => q.removeEventListener("change", onChange);
}
