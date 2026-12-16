import { lazy, Suspense, useMemo, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { veitAuthT, veitSsoRoutes } from "@veit/react-auth";
import { VeitSpinner, VeitToastProvider } from "@veit/react-controls";
import { ACCOUNT_URL, AuthProvider, LOGIN_URL } from "./api";
import { I18nProvider, useI18n } from "./i18n";
import { PRIVACY_PATH } from "./legal";
import { GalleryPage } from "./pages/GalleryPage";
import { Layout } from "./pages/Layout";
import { PrivacyPage } from "./pages/PrivacyPage";
import { AdminLayout } from "./pages/admin/AdminLayout";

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
const AdminUsersPage = lazyPage(() => import("./pages/admin/AdminPages").then((m) => m.AdminUsersPage));
const AdminLampsPage = lazyPage(() => import("./pages/admin/LampsPage").then((m) => m.LampsPage));
const AdminSettingsPage = lazyPage(() => import("./pages/admin/AdminPages").then((m) => m.AdminSettingsPage));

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

/** Texte der Anmeldeseiten in der Sprache der App. */
function useAuthT() {
  const { baseLocale } = useI18n();
  return useMemo(() => veitAuthT(baseLocale), [baseLocale]);
}

/** Seite, die erst beim Aufruf nachlädt. */
function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}

/** Kurze Bestätigungen und Fehler von Aktionen. */
function Toasts({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return <VeitToastProvider texts={{ close: t("close") }}>{children}</VeitToastProvider>;
}

export function App() {
  return (
    <AuthProvider>
      <I18nProvider>
        <Toasts>
          <Routes>
            <Route path="/" element={<GalleryPage />} />
            {/* Öffentlich, ohne Anmeldung. */}
            <Route path={PRIVACY_PATH} element={<PrivacyPage />} />
            <Route path="/lampe/:id" element={<Page><LampPage /></Page>} />
            <Route path="/lampe/:id/bearbeiten" element={<Page><EditorPage /></Page>} />
            <Route path="/neu" element={<Page><EditorPage /></Page>} />
            <Route path="/meine-lampen" element={<Page><MyLampsPage /></Page>} />
            <Route path="/konto" element={<Page><AccountPage /></Page>} />
            {/* Adminbereich aus dem Framework (@veit/react-admin); /admin führt zum ersten Reiter. */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="benutzer" element={<AdminUsersPage />} />
              <Route path="lampen" element={<AdminLampsPage />} />
              <Route path="einstellungen" element={<AdminSettingsPage />} />
            </Route>
            {/* Anmelden und alte Konto-Links: einheitlich aus dem Framework (Single Sign-on). */}
            {veitSsoRoutes({ loginUrl: LOGIN_URL, accountUrl: ACCOUNT_URL, useT: useAuthT })}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Toasts>
      </I18nProvider>
    </AuthProvider>
  );
}
