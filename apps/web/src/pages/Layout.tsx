import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LogIn, Plus } from "lucide-react";
import { ProtectedRoute, useVeitSsoLoginHref } from "@veit/react-auth";
import { AppShell, VeitAppFooter, VeitHeaderAction, VeitHeaderBar, VeitHeaderBrand, VeitSpinner } from "@veit/react-controls";
import { useVeitMenuNav } from "@veit/react-navigation";
import { LOGIN_URL, useAccount, type AccountUser } from "../api";
import { VeitLocaleSwitch } from "@veit/react-i18n";
import { VeitThemeSwitch } from "@veit/react-theme";
import { clearLampListCache } from "../features/lamps/useLampList";
import { useI18n } from "../i18n";
import { IMPRINT_URL, PRIVACY_PATH } from "../legal";

/** Textlinks wie in den anderen Apps. */
export const linkClass = "text-primary no-underline hover:underline";

/** Name im Konto-Menü: Anzeigename aus dem zentralen Konto, sonst Vor- und Nachname, sonst die Adresse. */
function accountName(user: AccountUser): string {
  return user.display_name?.trim() || `${user.first_name} ${user.last_name}`.trim() || user.email;
}

/**
 * Kopfzeile mit Galerie, eigenen Lampen, Admin, neuer Lampe, Theme, Sprache und Konto-Menü (Konto, Abmelden);
 * darunter die Seite.
 */
export function Layout({ children }: { children: ReactNode }) {
  const { t, locale, baseLocale } = useI18n();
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
            <VeitThemeSwitch locale={baseLocale} />
            <VeitLocaleSwitch />
            {!user && (
              <VeitHeaderAction icon={<LogIn className="size-4" />} label={t("login")} iconOnly onClick={() => window.location.assign(loginHref)} />
            )}
          </>
        }
        // Gestalten geht ohne Konto; angemeldet wird erst beim Speichern (EditorPage)
        pinned={<VeitHeaderAction variant="primary" icon={<Plus className="size-4" />} label={t("newLamp")} link={<Link to="/neu" />} />}
        account={
          user
            ? {
                label: accountName(user),
                description: user.email,
                leading: user.picture_url ? <img className="size-full object-cover" alt="" src={user.picture_url} /> : undefined,
                href: "/konto",
                items: [
                  {
                    id: "legal",
                    label: t("legalGroup"),
                    items: [
                      // Impressum zentral bei plenivo.de (extern, daher nicht über onNavigate).
                      { id: "imprint", label: t("imprint"), onSelect: () => window.location.assign(IMPRINT_URL) },
                      { id: "privacy", label: t("privacy"), href: PRIVACY_PATH },
                    ],
                  },
                ],
                onLogout: () => {
                  clearLampListCache();
                  void logout();
                },
              }
            : undefined
        }
      />
      <main id="main" className="relative min-h-0 flex-1 overflow-auto">
        {children}
      </main>
    </AppShell>
  );
}

/** Fußzeile der öffentlichen Startseite: Impressum (zentral bei plenivo.de) und Datenschutz, auch ohne Anmeldung. */
export function LegalFooter() {
  const { t } = useI18n();
  return (
    <VeitAppFooter>
      <nav aria-label={t("legalGroup")} className="flex flex-wrap justify-center gap-4">
        <a href={IMPRINT_URL} className={linkClass}>
          {t("imprint")}
        </a>
        <Link to={PRIVACY_PATH} className={linkClass}>
          {t("privacy")}
        </Link>
      </nav>
    </VeitAppFooter>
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
