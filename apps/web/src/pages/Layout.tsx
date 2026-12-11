import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LogIn, LogOut, Plus, UserRound } from "lucide-react";
import { ProtectedRoute, useVeitSsoLoginHref } from "@veit/react-auth";
import { AppShell, VeitHeaderAction, VeitHeaderBar, VeitHeaderBrand, VeitSpinner } from "@veit/react-controls";
import { useVeitMenuNav } from "@veit/react-navigation";
import { LOGIN_URL, useAccount } from "../api";
import { VeitLocaleSwitch } from "@veit/react-i18n";
import { VeitThemeSwitch } from "@veit/react-theme";
import { clearLampListCache } from "../features/lamps/useLampList";
import { useI18n } from "../i18n";

/** Textlinks wie in den anderen Apps. */
export const linkClass = "text-primary no-underline hover:underline";

/** Kopfzeile mit Galerie, eigenen Lampen, Admin, neuer Lampe, Theme, Sprache und Konto; darunter die Seite. */
export function Layout({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const { user, logout } = useAccount();
  const loginHref = useVeitSsoLoginHref(LOGIN_URL);
  const nav = useVeitMenuNav([
    { to: "/", label: t("navGallery") },
    ...(user ? [{ to: "/meine-lampen", label: t("navMine") }] : []),
    // Nur für Admins (users.is_admin, apps/api accounts.ts).
    ...(user?.is_admin ? [{ to: "/admin", label: t("navAdmin") }] : []),
  ]);

  return (
    <AppShell variant="fixed">
      <VeitHeaderBar
        className="shrink-0"
        locale={locale}
        brand={
          <Link to="/" className="text-inherit no-underline">
            {/* Aus branding/logo.svg (veit-app-icons). */}
            <VeitHeaderBrand logoSrc="/app-icon.svg" name={t("appName")} />
          </Link>
        }
        menu={nav.items}
        onNavigate={nav.onNavigate}
        menuAriaLabel={t("mainNavigation")}
        actions={
          <>
            <VeitThemeSwitch locale={locale} />
            <VeitLocaleSwitch />
            {user ? (
              <>
                <VeitHeaderAction icon={<UserRound className="size-4" />} label={t("navAccount")} iconOnly link={<Link to="/konto" />} />
                <VeitHeaderAction
                  icon={<LogOut className="size-4" />}
                  label={t("logout")}
                  iconOnly
                  onClick={() => {
                    clearLampListCache();
                    void logout();
                  }}
                />
              </>
            ) : (
              <VeitHeaderAction icon={<LogIn className="size-4" />} label={t("login")} iconOnly onClick={() => window.location.assign(loginHref)} />
            )}
          </>
        }
        // Gestalten geht ohne Konto; angemeldet wird erst beim Speichern (EditorPage)
        pinned={<VeitHeaderAction variant="primary" icon={<Plus className="size-4" />} label={t("newLamp")} link={<Link to="/neu" />} />}
      />
      <main id="main" className="relative min-h-0 flex-1 overflow-auto">
        {children}
      </main>
    </AppShell>
  );
}

/** Seiten nur mit Anmeldung; ohne Sitzung direkt zum zentralen Konto (LOGIN_URL?next=…), danach zurück hierher. */
export function SignedIn({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <ProtectedRoute
      loginPath={LOGIN_URL}
      external
      loadingFallback={
        <AppShell variant="center">
          <VeitSpinner size="lg" label={t("loading")} />
        </AppShell>
      }
    >
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}
