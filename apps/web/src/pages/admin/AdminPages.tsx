import { useEffect, useState } from "react";
import { VeitAdminSettingsPage, VeitAdminUsersPage } from "@veit/react-admin";
import { VEIT_PLENIVO_SMTP_SETTING_KEYS } from "@veit/react-app-settings";
import { VeitAlert } from "@veit/react-controls";
import { adminApi, adminUsersClient, settingsClient } from "../../api";
import { codeText, errorText } from "../../errors";
import { useI18n } from "../../i18n";

/** Benutzer aus dem Framework, dazu die Zahl der Lampen je Konto. */
export function AdminUsersPage() {
  const { t, locale } = useI18n();
  return (
    <VeitAdminUsersPage
      client={adminUsersClient}
      locale={locale}
      errorText={errorText}
      columns={[
        {
          id: "lamps",
          header: t("adminLamps"),
          align: "right",
          sortable: true,
          sortValue: (user) => Number(user.lamp_count ?? 0),
          cell: (user) => <span className="tabular-nums">{Number(user.lamp_count ?? 0)}</span>,
        },
      ]}
    />
  );
}

/** Einstellungen aus dem Framework: Mailversand (Schlüssel wie plenivo) mit Test-Mail; Hinweis, wenn SMTP aus STATE_DIR/env kommt. */
export function AdminSettingsPage() {
  const { t, locale } = useI18n();
  const [fromEnv, setFromEnv] = useState(false);
  useEffect(() => void adminApi.mail().then((m) => setFromEnv(m.smtp_from_env), () => undefined), []);
  return (
    <VeitAdminSettingsPage
      client={settingsClient}
      locale={locale}
      errorText={errorText}
      fieldErrorText={codeText}
      smtp={{ keys: VEIT_PLENIVO_SMTP_SETTING_KEYS }}
      notice={fromEnv ? <VeitAlert variant="info">{t("settingsFromEnv")}</VeitAlert> : null}
    />
  );
}
