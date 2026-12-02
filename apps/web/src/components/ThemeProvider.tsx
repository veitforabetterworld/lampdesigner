import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { applyTheme, readThemeChoice, resolveTheme, storeThemeChoice, watchSystemTheme, type ResolvedTheme, type ThemeChoice } from "../theme";

type ThemeApi = { choice: ThemeChoice; theme: ResolvedTheme; setChoice: (choice: ThemeChoice) => void };

const ThemeContext = createContext<ThemeApi | null>(null);

/** Hell/Dunkel für die ganze App: System, sonst die gespeicherte Wahl (src/theme.ts). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readThemeChoice());
  const [system, setSystem] = useState(0);
  const theme = useMemo(() => resolveTheme(choice), [choice, system]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => watchSystemTheme(() => setSystem((n) => n + 1)), []);

  const api = useMemo<ThemeApi>(
    () => ({
      choice,
      theme,
      setChoice: (next) => {
        storeThemeChoice(next);
        setChoiceState(next);
      },
    }),
    [choice, theme],
  );
  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext);
  if (!api) throw new Error("useTheme außerhalb von ThemeProvider"); // i18n-ignore: developer error
  return api;
}
