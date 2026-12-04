import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn, LogOut, Monitor, Moon, Plus, Sun, UserRound } from "lucide-react";
import { ProtectedRoute, useVeitSsoLoginHref } from "@veit/react-auth";
import { AppShell, VeitAppHeader, VeitButton, VeitIconButton, VeitSpinner } from "@veit/react-controls";
import { authClient, LOGIN_URL, useAccount } from "../api";
import { useTheme } from "../components/ThemeProvider";
import type { MessageKey } from "../i18n/de";
import { useI18n } from "../i18n/I18nProvider";

/** Textlinks wie in den anderen Apps. */
export const linkClass = "text-primary no-underline hover:underline";

type NavItem = { to: string; label: MessageKey; exact?: boolean };

const NAV: NavItem[] = [{ to: "/", label: "navGallery", exact: true }];
const SIGNED_IN_NAV: NavItem[] = [{ to: "/meine-lampen", label: "navMine" }];
/** Nur für Admins (users.is_admin, apps/api accounts.ts). */
const ADMIN_NAV: NavItem[] = [{ to: "/admin", label: "navAdmin" }];

function navClass(active: boolean): string {
  return `whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium no-underline transition ${
    active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;
}

/** Die andere Sprache als kurzer Schalter. */
function LocaleSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <VeitButton variant="ghost" aria-label={t("switchLocale")} title={t("switchLocale")} onClick={() => setLocale(locale === "de" ? "en" : "de")}>
      {locale === "de" ? "EN" : "DE"}
    </VeitButton>
  );
}

/** System → hell → dunkel → System. */
function ThemeSwitch() {
  const { t } = useI18n();
  const { choice, setChoice } = useTheme();
  const next = choice === "system" ? "light" : choice === "light" ? "dark" : "system";
  const label = { system: t("themeSystem"), light: t("themeLight"), dark: t("themeDark") }[choice];
  const icon = choice === "system" ? <Monitor className="size-4" /> : choice === "light" ? <Sun className="size-4" /> : <Moon className="size-4" />;
  return <VeitIconButton variant="ghost" size="sm" label={`${t("themeSwitch")}: ${label}`} icon={icon} onClick={() => setChoice(next)} />;
}

/** Kopfzeile mit Galerie, eigenen Lampen, Admin, neuer Lampe, Theme, Sprache und Konto; darunter die Seite. */
export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user, logout } = useAccount();
  const nav = [...NAV, ...(user ? SIGNED_IN_NAV : []), ...(user?.is_admin ? ADMIN_NAV : [])];
  const loginHref = useVeitSsoLoginHref(LOGIN_URL);

  return (
    <AppShell variant="fixed">
      <VeitAppHeader
        className="shrink-0 border-b border-border"
        density="compact"
        brand={
          <Link to="/" className="flex items-center gap-2 text-inherit no-underline">
            {/* Aus branding/logo.svg (veit-app-icons). */}
            <img src="/app-icon.svg" alt="" className="size-8 rounded-lg" />
            <strong className="hidden text-base tracking-tight sm:inline">{t("appName")}</strong>
          </Link>
        }
        nav={
          <nav className="flex min-w-0 items-center gap-1 overflow-x-auto" aria-label={t("mainNavigation")}>
            {nav.map((item) => {
              const active = item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to);
              return (
                <Link key={item.to} to={item.to} className={navClass(active)}>
                  {t(item.label)}
                </Link>
              );
            })}
          </nav>
        }
        tools={
          <div className="flex items-center gap-1">
            <VeitButton asChild size="sm">
              {user ? (
                <Link to="/neu" className="no-underline">
                  <Plus className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{t("newLamp")}</span>
                </Link>
              ) : (
                <a href={authClient.loginUrl("/neu")} className="no-underline">
                  <Plus className="size-4" aria-hidden />
                  <span className="hidden sm:inline">{t("newLamp")}</span>
                </a>
              )}
            </VeitButton>
            <ThemeSwitch />
            <span className="hidden sm:inline-flex">
              <LocaleSwitch />
            </span>
            {user ? (
              <>
                <VeitIconButton variant="ghost" size="sm" label={t("navAccount")} icon={<UserRound className="size-4" />} onClick={() => navigate("/konto")} />
                <VeitIconButton
                  variant="ghost"
                  size="sm"
                  label={t("logout")}
                  icon={<LogOut className="size-4" />}
                  onClick={() => void logout()}
                />
              </>
            ) : (
              <VeitIconButton
                variant="ghost"
                size="sm"
                label={t("login")}
                icon={<LogIn className="size-4" />}
                onClick={() => window.location.assign(loginHref)}
              />
            )}
          </div>
        }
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
