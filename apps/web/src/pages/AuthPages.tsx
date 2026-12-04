import { useEffect, useMemo } from "react";
import { VeitSsoLogin, veitAuthT } from "@veit/react-auth";
import { AppShell, VeitSpinner } from "@veit/react-controls";
import { ACCOUNT_URL, API_BASE, authClient } from "../api";
import { useI18n } from "../i18n/I18nProvider";
import { LocaleSwitch, ThemeSwitch } from "./Layout";

/**
 * Anmelden über das zentrale Konto (Single Sign-on, @veit/oidc-client in apps/api): die Seite geht direkt weiter und
 * bleibt nur nach einer abgelehnten Anmeldung (?sso_error=) stehen. Registrieren, Passwort vergessen und E-Mail
 * bestätigen gibt es nur noch im Konto.
 */

function Brand() {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-between gap-3">
      <strong className="text-xl font-bold">{t("appName")}</strong>
      <div className="flex items-center gap-1">
        <ThemeSwitch />
        <LocaleSwitch />
      </div>
    </div>
  );
}

export function LoginPage() {
  const { locale } = useI18n();
  const t = useMemo(() => veitAuthT(locale), [locale]);
  return (
    <AppShell variant="center">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Brand />
        <VeitSsoLogin loginUrl={`${API_BASE}/auth/login`} t={t} className="flex flex-col gap-4" />
      </div>
    </AppShell>
  );
}

/** Alte Links (Registrieren, Passwort vergessen, Mail-Links): weiter ins Konto bzw. zur Registrierung dort. */
export function AccountRedirect({ register = false }: { register?: boolean }) {
  const { t } = useI18n();
  useEffect(() => {
    window.location.replace(register ? `${authClient.loginUrl("/")}&prompt=create` : ACCOUNT_URL);
  }, [register]);
  return <VeitSpinner size="lg" label={t("loading")} />;
}
