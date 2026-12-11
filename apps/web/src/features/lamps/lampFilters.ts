import type { ListOptions } from "../../api";

/** Sortierung aller Lampenlisten. */
export const LAMP_SORTS = ["new", "top", "old"] as const;
export type LampSort = (typeof LAMP_SORTS)[number];

/** Filter „Meine Lampen“: alle, nur öffentliche, nur private. */
export const MINE_FILTERS = ["all", "public", "private"] as const;
export type MineFilter = (typeof MINE_FILTERS)[number];

/** Filter „Admin · Lampen“: alle, nur private, nur ausgeblendete. */
export const ADMIN_FILTERS = ["all", "private", "hidden"] as const;
export type AdminFilter = (typeof ADMIN_FILTERS)[number];

/** API-Parameter zum Filter von „Meine Lampen“. */
export function mineFilterOptions(filter: MineFilter): Pick<ListOptions, "visibility"> {
  return filter === "all" ? {} : { visibility: filter };
}

/** API-Parameter zum Filter von „Admin · Lampen“. */
export function adminFilterOptions(filter: AdminFilter): Pick<ListOptions, "visibility" | "hidden"> {
  if (filter === "private") return { visibility: "private" };
  if (filter === "hidden") return { hidden: true };
  return {};
}

/** Wert aus einer Auswahl (Reiter, Select) zurück in den Typ; Unbekanntes wird zum ersten Wert. */
export function pickOf<T extends string>(values: readonly T[], value: string): T {
  return (values as readonly string[]).includes(value) ? (value as T) : values[0];
}
