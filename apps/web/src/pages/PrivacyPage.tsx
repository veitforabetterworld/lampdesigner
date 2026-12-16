import type { ReactNode } from "react";
import { VeitPage, VeitPanel } from "@veit/react-controls";
import { useI18n, type MessageKey } from "../i18n";
import { ACCOUNT_PRIVACY_URL, IMPRINT_URL, OPERATOR } from "../legal";
import { Layout, linkClass } from "./Layout";

type Block = { text: MessageKey } | { lead: MessageKey; text: MessageKey } | { operator: true };

/** Abschnitte in Lesereihenfolge (Anker-id, Titel, Absätze). */
const SECTIONS: Array<{ id: string; title: MessageKey; blocks: Block[] }> = [
  {
    id: "verantwortlich",
    title: "privControllerTitle",
    blocks: [{ text: "privControllerText" }, { operator: true }, { text: "privControllerContact" }],
  },
  {
    id: "hosting",
    title: "privHostingTitle",
    blocks: [{ text: "privHostingText1" }, { text: "privHostingText2" }, { text: "privHostingText3" }],
  },
  { id: "konto", title: "privAccountTitle", blocks: [{ text: "privAccountText1" }, { text: "privAccountText2" }] },
  {
    id: "daten",
    title: "privDataTitle",
    blocks: [
      { lead: "privDataLampsLead", text: "privDataLampsText" },
      { lead: "privDataGalleryLead", text: "privDataGalleryText" },
      { lead: "privDataRatingsLead", text: "privDataRatingsText" },
      { lead: "privDataAdminLead", text: "privDataAdminText" },
    ],
  },
  { id: "drittanbieter", title: "privThirdTitle", blocks: [{ text: "privThirdBrowser" }, { text: "privThirdServer" }] },
  { id: "speicher", title: "privStorageTitle", blocks: [{ text: "privStorageCookies" }, { text: "privStorageLocal" }] },
  { id: "rechtsgrundlagen", title: "privLegalTitle", blocks: [{ text: "privLegalText" }] },
  { id: "speicherdauer", title: "privRetentionTitle", blocks: [{ text: "privRetentionText1" }, { text: "privRetentionText2" }] },
  { id: "rechte", title: "privRightsTitle", blocks: [{ text: "privRightsText1" }, { text: "privRightsText2" }] },
  { id: "kontakt", title: "privContactTitle", blocks: [{ text: "privContactText" }] },
];

/** Links, die in den Texten als Platzhalter stehen ({email}, {imprint}, {account}). */
const LINKS: Record<string, { href: string; label: string }> = {
  email: { href: `mailto:${OPERATOR.email}`, label: OPERATOR.email },
  imprint: { href: IMPRINT_URL, label: IMPRINT_URL.replace(/^https:\/\//, "") },
  account: { href: ACCOUNT_PRIVACY_URL, label: ACCOUNT_PRIVACY_URL.replace(/^https:\/\//, "") },
};

/** Text mit Platzhaltern als Absatz mit Links. */
function withLinks(text: string): ReactNode[] {
  return text.split(/\{(\w+)\}/).map((part, index) => {
    const link = index % 2 === 1 ? LINKS[part] : undefined;
    return link ? (
      <a key={part} href={link.href} className={linkClass}>
        {link.label}
      </a>
    ) : (
      part
    );
  });
}

/** Datenschutzerklärung, öffentlich ohne Anmeldung (/datenschutz). */
export function PrivacyPage() {
  const { t, locale } = useI18n();

  function block(entry: Block, index: number): ReactNode {
    if ("operator" in entry) {
      return (
        <address key={index} className="not-italic">
          {OPERATOR.name}
          <br />
          {OPERATOR.street}
          <br />
          {OPERATOR.city}
          <br />
          {t("privCountry")}
        </address>
      );
    }
    if ("lead" in entry) {
      return (
        <p key={index}>
          <strong>{t(entry.lead)}</strong> {withLinks(t(entry.text))}
        </p>
      );
    }
    return <p key={index}>{withLinks(t(entry.text))}</p>;
  }

  return (
    <Layout>
      <VeitPage width="narrow" title={t("privTitle")} description={t("privUpdated")} locale={locale}>
        <div className="flex flex-col gap-4">
          <p>{t("privIntro")}</p>
          {SECTIONS.map((section) => (
            <VeitPanel key={section.id} id={section.id} title={t(section.title)} headingLevel={2}>
              <div className="flex flex-col gap-3">{section.blocks.map(block)}</div>
            </VeitPanel>
          ))}
        </div>
      </VeitPage>
    </Layout>
  );
}
