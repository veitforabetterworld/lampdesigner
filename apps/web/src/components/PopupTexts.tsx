import { useMemo, type ReactNode } from "react";
import { VeitPopupTextsProvider } from "@veit/react-dialog";
import { useI18n } from "../i18n";

/**
 * Texte der Popups in der Sprache der App. Eigenes Modul, damit der
 * Popup-Code (react-dialog, Radix Dialog) erst mit den nachgeladenen Seiten kommt und nicht schon mit der Galerie.
 */
export function PopupTexts({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const value = useMemo(
    () => ({
      close: t("close"),
      save: t("save"),
      unsavedTitle: t("unsavedTitle"),
      unsavedMessage: t("unsavedMessage"),
      unsavedKeep: t("unsavedKeepEditing"),
      unsavedDiscard: t("unsavedDiscard"),
    }),
    [t],
  );
  return <VeitPopupTextsProvider value={value}>{children}</VeitPopupTextsProvider>;
}
