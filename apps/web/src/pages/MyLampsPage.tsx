import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { VeitAlert, VeitButton, VeitTabBar } from "@veit/react-controls";
import { useAccount } from "../api";
import { EmptyLamps, LampGrid } from "../features/lamps/LampGrid";
import { useLampList } from "../features/lamps/useLampList";
import { useI18n } from "../i18n/I18nProvider";
import { SignedIn } from "./Layout";

type Sort = "new" | "top" | "old";

/** Eigene Lampen, auch private und ausgeblendete. */
export function MyLampsPage() {
  return (
    <SignedIn>
      <MyLamps />
    </SignedIn>
  );
}

function MyLamps() {
  const { t } = useI18n();
  const { user } = useAccount();
  const [sort, setSort] = useState<Sort>("new");
  const list = useLampList({ scope: "mine", sort });
  const unverified = user !== null && user.email_verified_at === null;

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-3 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="m-0 text-3xl font-semibold tracking-tight">{t("mineTitle")}</h1>
          <p className="mb-0 mt-2 text-muted-foreground">{t("mineIntro")}</p>
        </div>
        <div className="flex items-center gap-3">
          <VeitTabBar<Sort>
            value={sort}
            onChange={setSort}
            ariaLabel={t("sortLabel")}
            className="border-b-0 pb-0"
            items={[
              { id: "new", label: t("sortNew") },
              { id: "top", label: t("sortTop") },
              { id: "old", label: t("sortOld") },
            ]}
          />
          <VeitButton asChild>
            <Link to="/neu" className="no-underline">
              <Plus className="size-4" aria-hidden />
              {t("newLamp")}
            </Link>
          </VeitButton>
        </div>
      </header>
      {unverified && (
        <VeitAlert variant="warning">
          {t("verifyHint")}{" "}
          <Link to="/konto" className="text-primary">
            {t("toAccount")}
          </Link>
        </VeitAlert>
      )}
      <LampGrid
        lamps={list.lamps}
        error={list.error}
        busy={list.busy}
        hasMore={list.hasMore}
        onMore={list.more}
        showOwnerBadges
        empty={<EmptyLamps title={t("mineEmpty")} description={t("mineEmptyHint")} />}
      />
    </div>
  );
}
