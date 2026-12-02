import { createDrizzle, createPool } from "@veit/db";
import { env } from "../env.js";
import * as schema from "./schema.js";

/** Ein Pool für alles: drizzle (lampdesigner), die Stores der Framework-Pakete und den Health-Check. */
export const pool = createPool({ connectionString: env.databaseUrl, pool: { application_name: "lampdesigner-api" } });

export const db = createDrizzle(pool, schema);

export type Db = typeof db;
