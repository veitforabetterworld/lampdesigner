import { defineConfig } from "drizzle-kit";

// Nur die Tabellen von lampdesigner; die der Framework-Pakete (src/db/framework-tables.ts) legen die Pakete selbst an.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
