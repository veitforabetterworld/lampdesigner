import { customType } from "drizzle-orm/pg-core";

/** bigint als Text, wie node-postgres int8 liefert (Ids); in SQL ein gewöhnliches bigint. */
export const bigintText = customType<{ data: string; driverData: string }>({
  dataType: () => "bigint",
});
