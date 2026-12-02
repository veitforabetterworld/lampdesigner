import { useNavigate } from "react-router-dom";
import { VeitAccountSettings, veitAccountTexts } from "@veit/react-account";
import { veitAuthErrorText, veitAuthT } from "@veit/react-auth";
import { VeitPage } from "@veit/react-controls";
import { accountClient, authClient, useAccount } from "../api";
import { useI18n } from "../i18n/I18nProvider";
import { SignedIn } from "./Layout";

/** Profil, E-Mail, Passwort, MFA, Sitzungen, Konto löschen (Framework). */
export function AccountPage() {
  return (
    <SignedIn>
      <AccountSettings />
    </SignedIn>
  );
}

function AccountSettings() {
  const { locale } = useI18n();
  const { user, refreshUser } = useAccount();
  const navigate = useNavigate();
  const authT = veitAuthT(locale);
  if (!user) return null;

  return (
    <VeitPage width="narrow">
      <VeitAccountSettings
        client={accountClient}
        user={{
          firstName: user.first_name,
          lastName: user.last_name,
          email: user.email,
          emailVerified: user.email_verified_at !== null,
        }}
        texts={veitAccountTexts[locale]}
        errorText={(err: unknown) => veitAuthErrorText(err, authT)}
        onUserChanged={() => void refreshUser()}
        onDeleted={() => {
          void refreshUser();
          navigate("/", { replace: true });
        }}
        resendVerification={() => authClient.resendVerification()}
      />
    </VeitPage>
  );
}
