import { useState } from "react";
import { Link } from "react-router-dom";
import { VeitFilterBar, VeitPage, VeitPanelCard, VeitSelect } from "@veit/react-controls";
import { LampEmpty, LampGrid, LampSortChoice, useLampCount } from "../features/lamps/LampGrid";
import { MINE_FILTERS, mineFilterOptions, pickOf, type LampSort, type MineFilter } from "../features/lamps/lampFilters";
import { useLampList } from "../features/lamps/useLampList";
import { useI18n } from "../i18n";
import { SignedIn } from "./Layout";

/** Eigene Lampen, auch private und ausgeblendete. */
export function MyLampsPage() {
  return (
    <SignedIn>
      <MyLamps />
    </SignedIn>
  );
}

function MyLamps() {
  const { t, locale } = useI18n();
  const [sort, setSort] = useState<LampSort>("new");
  const [filter, setFilter] = useState<MineFilter>("all");
  const [q, setQ] = useState("");
  const list = useLampList({ scope: "mine", sort, q, ...mineFilterOptions(filter) });
  const count = useLampCount(list);
  const filtered = q !== "" || filter !== "all";

  return (
    <VeitPage width="wide" title={t("mineTitle")} description={t("mineIntro")} locale={locale}>
      <div className="flex flex-col gap-4">
        <VeitFilterBar
          sticky
          locale={locale}
          search={{ value: q, onChange: setQ, placeholder: t("searchPlaceholder") }}
          filters={
            <VeitSelect
              aria-label={t("filterLabel")}
              value={filter}
              onValueChange={(value) => setFilter(pickOf(MINE_FILTERS, value))}
              options={[
                { value: "all", label: t("filterAllLamps") },
                { value: "public", label: t("visibilityPublic") },
                { value: "private", label: t("visibilityPrivate") },
              ]}
            />
          }
          activeFilterCount={filter === "all" ? 0 : 1}
          activeFilters={
            filter === "all"
              ? []
              : [{ id: "visibility", label: filter === "public" ? t("visibilityPublic") : t("visibilityPrivate"), onRemove: () => setFilter("all") }]
          }
          onReset={() => setFilter("all")}
          chips={<LampSortChoice value={sort} onChange={setSort} />}
          count={count}
        />
        <LampGrid
          list={list}
          own
          // Statt eines Knopfs im Kopf: die erste Karte legt eine neue Lampe an (die Kopfzeile hat „+ Neue Lampe“).
          first={
            filtered ? undefined : (
              <VeitPanelCard variant="add" link={<Link to="/neu" />} title={t("newLamp")} description={t("newLampHint")} locale={locale} />
            )
          }
          empty={<LampEmpty title={filtered ? t("searchEmpty") : t("mineEmpty")} description={filtered ? undefined : t("mineEmptyHint")} />}
        />
      </div>
    </VeitPage>
  );
}
