/** Modus des Editors: `simple` = vier Schritte, `expert` = jeder Wert einzeln (aufklappbare Gruppen). */
export const EDITOR_MODES = ["simple", "expert"] as const;
export type EditorMode = (typeof EDITOR_MODES)[number];

/** Der Modus wird pro Gerät gemerkt (Entscheidung zu Frage 47). */
export const EDITOR_MODE_KEY = "lampdesigner-editor-mode";

type Store = Pick<Storage, "getItem" | "setItem">;

function defaultStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Gemerkter Modus; ohne Eintrag (oder ohne Speicher) der einfache Editor. */
export function readEditorMode(store: Store | null = defaultStore()): EditorMode {
  try {
    return store?.getItem(EDITOR_MODE_KEY) === "expert" ? "expert" : "simple";
  } catch {
    return "simple";
  }
}

export function writeEditorMode(mode: EditorMode, store: Store | null = defaultStore()): void {
  try {
    store?.setItem(EDITOR_MODE_KEY, mode);
  } catch {
    /* privates Fenster: dann nur für diese Sitzung */
  }
}
