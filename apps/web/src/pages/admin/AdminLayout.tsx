import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { VeitAdminLayout } from "@veit/react-admin";
import { VeitSpinner } from "@veit/react-controls";
import { LOGIN_URL } from "../../api";
import { useI18n } from "../../i18n";
import { Layout } from "../Layout";

/** Adminbereich im Rahmen der App: Prüfung der Admin-Rolle und Reiter aus dem Framework, Seiten laden nach. */
export function AdminLayout() {
  const { t, locale } = useI18n();
  return (
    <Layout>
      <VeitAdminLayout
        loginUrl={LOGIN_URL}
        locale={locale}
        width="default"
        items={[
          { path: "/admin/benutzer", label: t("adminUsers") },
          { path: "/admin/lampen", label: t("adminLamps") },
          { path: "/admin/einstellungen", label: t("adminSettings") },
        ]}
      >
        <Suspense
          fallback={
            <div className="grid place-items-center p-10">
              <VeitSpinner size="lg" label={t("loading")} />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </VeitAdminLayout>
    </Layout>
  );
}
