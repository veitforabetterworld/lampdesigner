import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell, VeitSpinner, VeitToastProvider } from "@veit/react-controls";
import { AuthProvider } from "./api";
import { ThemeProvider } from "./components/ThemeProvider";
import { I18nProvider, useI18n } from "./i18n/I18nProvider";
import { GalleryPage } from "./pages/GalleryPage";
import { Layout } from "./pages/Layout";

/**
 * Seite, die erst beim Aufruf nachlädt. Die Galerie ist die Startseite und kommt direkt mit; Editor und Lampen-Detail
 * holen three.js zusätzlich erst mit der 3D-Ansicht (features/viewer/LazyLampViewer). Die Nachfrage bei ungespeicherten
 * Änderungen lädt parallel zur Seite, weil nur nachgeladene Seiten Bearbeiten-Dialoge haben.
 */
function lazyPage(load: () => Promise<ComponentType>) {
  return lazy(async () => {
    const [Content, { UnsavedConfirm }] = await Promise.all([load(), import("./components/UnsavedConfirm")]);
    return {
      default: function LazyPage() {
        return (
          <UnsavedConfirm>
            <Content />
          </UnsavedConfirm>
        );
      },
    };
  });
}

const LampPage = lazyPage(() => import("./pages/LampPage").then((m) => m.LampPage));
const EditorPage = lazyPage(() => import("./pages/EditorPage").then((m) => m.EditorPage));
const MyLampsPage = lazyPage(() => import("./pages/MyLampsPage").then((m) => m.MyLampsPage));
const AccountPage = lazyPage(() => import("./pages/AccountPage").then((m) => m.AccountPage));
const UsersPage = lazyPage(() => import("./pages/admin/UsersPage").then((m) => m.UsersPage));
const LampsPage = lazyPage(() => import("./pages/admin/LampsPage").then((m) => m.LampsPage));
const SettingsPage = lazyPage(() => import("./pages/admin/SettingsPage").then((m) => m.SettingsPage));
const LoginPage = lazyPage(() => import("./pages/AuthPages").then((m) => m.LoginPage));
const RegisterPage = lazyPage(() => import("./pages/AuthPages").then((m) => m.RegisterPage));
const ForgotPasswordPage = lazyPage(() => import("./pages/AuthPages").then((m) => m.ForgotPasswordPage));
const ResetPasswordPage = lazyPage(() => import("./pages/AuthPages").then((m) => m.ResetPasswordPage));
const VerifyEmailPage = lazyPage(() => import("./pages/AuthPages").then((m) => m.VerifyEmailPage));

/** Solange eine Seite nachlädt: Kopfzeile schon da, darunter der Spinner. */
function PageLoading() {
  const { t } = useI18n();
  return (
    <Layout>
      <div className="grid h-full place-items-center">
        <VeitSpinner size="lg" label={t("loading")} />
      </div>
    </Layout>
  );
}

/** Wie PageLoading, aber ohne Kopfzeile – die Anmeldeseiten haben keine. */
function AuthLoading() {
  const { t } = useI18n();
  return (
    <AppShell variant="center">
      <VeitSpinner size="lg" label={t("loading")} />
    </AppShell>
  );
}

/** Seite, die erst beim Aufruf nachlädt. */
function Page({ children, auth = false }: { children: ReactNode; auth?: boolean }) {
  return <Suspense fallback={auth ? <AuthLoading /> : <PageLoading />}>{children}</Suspense>;
}

/** Kurze Bestätigungen und Fehler von Aktionen. */
function Toasts({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return <VeitToastProvider texts={{ close: t("close") }}>{children}</VeitToastProvider>;
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <Toasts>
            <Routes>
              <Route path="/" element={<GalleryPage />} />
              <Route path="/lampe/:id" element={<Page><LampPage /></Page>} />
              <Route path="/lampe/:id/bearbeiten" element={<Page><EditorPage /></Page>} />
              <Route path="/neu" element={<Page><EditorPage /></Page>} />
              <Route path="/meine-lampen" element={<Page><MyLampsPage /></Page>} />
              <Route path="/konto" element={<Page><AccountPage /></Page>} />
              <Route path="/admin" element={<Navigate to="/admin/benutzer" replace />} />
              <Route path="/admin/benutzer" element={<Page><UsersPage /></Page>} />
              <Route path="/admin/lampen" element={<Page><LampsPage /></Page>} />
              <Route path="/admin/einstellungen" element={<Page><SettingsPage /></Page>} />
              <Route path="/anmelden" element={<Page auth><LoginPage /></Page>} />
              <Route path="/registrieren" element={<Page auth><RegisterPage /></Page>} />
              <Route path="/passwort-vergessen" element={<Page auth><ForgotPasswordPage /></Page>} />
              <Route path="/passwort-neu" element={<Page auth><ResetPasswordPage /></Page>} />
              <Route path="/e-mail-bestaetigen" element={<Page auth><VerifyEmailPage /></Page>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Toasts>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
