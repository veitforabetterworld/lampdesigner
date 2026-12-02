import { useMemo, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { VeitToastProvider } from "@veit/react-controls";
import { createVeitDialogUnsavedConfirm, VeitDialogUnsavedConfirmProvider } from "@veit/react-dialog";
import { AuthProvider } from "./api";
import { ThemeProvider } from "./components/ThemeProvider";
import { I18nProvider, useI18n } from "./i18n/I18nProvider";
import { AccountPage } from "./pages/AccountPage";
import { LampsPage } from "./pages/admin/LampsPage";
import { SettingsPage } from "./pages/admin/SettingsPage";
import { UsersPage } from "./pages/admin/UsersPage";
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from "./pages/AuthPages";
import { EditorPage } from "./pages/EditorPage";
import { GalleryPage } from "./pages/GalleryPage";
import { LampPage } from "./pages/LampPage";
import { MyLampsPage } from "./pages/MyLampsPage";

/** Kurze Bestätigungen und Fehler von Aktionen. */
function Toasts({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return <VeitToastProvider texts={{ close: t("close") }}>{children}</VeitToastProvider>;
}

/** Nachfrage, wenn ein Bearbeiten-Dialog mit ungespeicherten Änderungen geschlossen wird. */
function UnsavedConfirm({ children }: { children: ReactNode }) {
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

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <Toasts>
            <UnsavedConfirm>
              <Routes>
                <Route path="/" element={<GalleryPage />} />
                <Route path="/lampe/:id" element={<LampPage />} />
                <Route path="/lampe/:id/bearbeiten" element={<EditorPage />} />
                <Route path="/neu" element={<EditorPage />} />
                <Route path="/meine-lampen" element={<MyLampsPage />} />
                <Route path="/konto" element={<AccountPage />} />
                <Route path="/admin" element={<Navigate to="/admin/benutzer" replace />} />
                <Route path="/admin/benutzer" element={<UsersPage />} />
                <Route path="/admin/lampen" element={<LampsPage />} />
                <Route path="/admin/einstellungen" element={<SettingsPage />} />
                <Route path="/anmelden" element={<LoginPage />} />
                <Route path="/registrieren" element={<RegisterPage />} />
                <Route path="/passwort-vergessen" element={<ForgotPasswordPage />} />
                <Route path="/passwort-neu" element={<ResetPasswordPage />} />
                <Route path="/e-mail-bestaetigen" element={<VerifyEmailPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </UnsavedConfirm>
          </Toasts>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
