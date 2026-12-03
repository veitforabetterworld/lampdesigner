import { useMemo, type ReactNode } from "react";
import { createVeitDialogUnsavedConfirm, VeitDialogUnsavedConfirmProvider } from "@veit/react-dialog";
import { useI18n } from "../i18n/I18nProvider";

/**
 * Nachfrage, wenn ein Bearbeiten-Dialog mit ungespeicherten Änderungen geschlossen wird. Eigenes Modul, damit der
 * Dialog-Code (react-dialog, Radix Dialog) erst mit den nachgeladenen Seiten kommt und nicht schon mit der Galerie.
 */
export function UnsavedConfirm({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const value = useMemo(
    () =>
      createVeitDialogUnsavedConfirm({
        title: t("unsavedTitle"),
        message: t("unsavedMessage"),
        saveLabel: t("save"),
        confirmLabel: t("unsavedDiscard"),
        cancelLabel: t("unsavedKeepEditing"),
        closeAriaLabel: t("close"),
      }),
    [t],
  );
  return <VeitDialogUnsavedConfirmProvider value={value}>{children}</VeitDialogUnsavedConfirmProvider>;
}
