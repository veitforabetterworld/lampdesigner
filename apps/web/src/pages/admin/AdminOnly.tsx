import type { ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { VeitTabBar } from "@veit/react-controls";
import { useAccount } from "../../api";
import { useI18n } from "../../i18n/I18nProvider";
import { SignedIn } from "../Layout";

const TABS = ["/admin/benutzer", "/admin/lampen", "/admin/einstellungen"] as const;

function AdminGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAccount();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  if (loading) return null;
  if (!user?.is_admin) return <Navigate to="/" replace />;
  const current = TABS.find((tab) => location.pathname.startsWith(tab)) ?? TABS[0];
  return (
    <div className="flex flex-col">
      <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
        <VeitTabBar
          value={current}
          onChange={(path) => navigate(path)}
          ariaLabel={t("navAdmin")}
          items={[
            { id: TABS[0], label: t("adminUsers") },
            { id: TABS[1], label: t("adminLamps") },
            { id: TABS[2], label: t("adminSettings") },
          ]}
        />
      </div>
      {children}
    </div>
  );
}

/** Seiten des Adminbereichs: angemeldet und Admin, sonst zur Galerie. */
export function AdminOnly({ children }: { children: ReactNode }) {
  return (
    <SignedIn>
      <AdminGate>{children}</AdminGate>
    </SignedIn>
  );
}
