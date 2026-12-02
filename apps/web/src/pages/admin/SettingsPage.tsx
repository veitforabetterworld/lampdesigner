import { useCallback, useEffect, useMemo, useState } from "react";
import {
  VeitSettingsGroups,
  veitSettingsGroupsTexts,
  VEIT_PLENIVO_SMTP_SETTING_KEYS,
  veitSmtpSettingsGroup,
  veitSmtpSettingsTexts,
  type VeitSettingsGroup,
  type VeitSettingsValues,
} from "@veit/react-app-settings";
import { VeitAlert, VeitPage } from "@veit/react-controls";
import { adminApi, settingsClient } from "../../api";
import { codeText, errorDetail, errorText } from "../../errors";
import { useI18n } from "../../i18n/I18nProvider";
import { AdminOnly } from "./AdminOnly";

/** Fehler der Test-Mail mit der Antwort des Mailservers, damit ein falsches Passwort oder ein Port auffällt. */
function testMailErrorText(error: unknown): string {
  const detail = errorDetail(error);
  return detail ? `${errorText(error)} (${detail})` : errorText(error);
}

/** Einstellungen des Admins (@veit/app-settings): Mailversand mit Test-Mail. Stehen SMTP-Werte in STATE_DIR/env, gelten diese (Hinweis oben). */
export function SettingsPage() {
  return (
    <AdminOnly>
      <Settings />
    </AdminOnly>
  );
}

function Settings() {
  const { t, locale } = useI18n();
  const [values, setValues] = useState<VeitSettingsValues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fromEnv, setFromEnv] = useState(false);
  useEffect(() => void adminApi.mail().then((m) => setFromEnv(m.smtp_from_env), () => undefined), []);
  const reload = useCallback(() => {
    settingsClient.list().then(setValues, (e: unknown) => setError(errorText(e)));
  }, []);
  useEffect(reload, [reload]);

  const groups = useMemo<VeitSettingsGroup[]>(
    () => [veitSmtpSettingsGroup(veitSmtpSettingsTexts[locale], {
        keys: VEIT_PLENIVO_SMTP_SETTING_KEYS,
        onTestMail: adminApi.testMail,
        errorText: testMailErrorText,
      })],
    [locale],
  );

  return (
    <VeitPage width="narrow" className="pt-4">
      {error && <VeitAlert>{error}</VeitAlert>}
      {fromEnv && <VeitAlert variant="info">{t("settingsFromEnv")}</VeitAlert>}
      {!(error && values === null) && (
        <VeitSettingsGroups
          title={t("settingsTitle")}
          groups={groups}
          values={values}
          texts={veitSettingsGroupsTexts[locale]}
          errorText={errorText}
          fieldErrorText={codeText}
          onSave={async (patch) => setValues(await settingsClient.save(patch))}
          onReveal={settingsClient.reveal}
        />
      )}
    </VeitPage>
  );
}
