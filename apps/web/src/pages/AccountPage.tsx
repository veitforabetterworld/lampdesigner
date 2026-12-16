import { VeitSsoAccountSettings, veitAccountTexts } from "@veit/react-account";
import { veitAuthErrorText, veitAuthT } from "@veit/react-auth";
import { VeitPage } from "@veit/react-controls";
import { ACCOUNT_URL, accountClient, useAccount } from "../api";
import { useI18n } from "../i18n";
import { SignedIn } from "./Layout";

/** Wer angemeldet ist, Link ins zentrale Konto (Profil, Passwort, Zwei-Faktor, Löschen), Sitzungen dieser App. */
export function AccountPage() {
  return (
    <SignedIn>
      <AccountSettings />
    </SignedIn>
  );
}

function AccountSettings() {
  const { t, locale, baseLocale } = useI18n();
  const { user } = useAccount();
  const authT = veitAuthT(baseLocale);
  if (!user) return null;

  return (
    <VeitPage width="narrow" title={t("navAccount")} locale={locale}>
      <VeitSsoAccountSettings
        client={accountClient}
        user={{ firstName: user.first_name, lastName: user.last_name, email: user.email, pictureUrl: user.picture_url }}
        texts={veitAccountTexts[baseLocale]}
        errorText={(err: unknown) => veitAuthErrorText(err, authT)}
        manageUrl={ACCOUNT_URL}
      />
    </VeitPage>
  );
}
