import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { VeitGroupsClient } from "@veit/groups";
import { accountServiceClient, reportServiceUse } from "./account-grant.js";

describe("Nutzung ans Konto melden", () => {
  it("Client nur mit Schlüssel und Adresse", () => {
    assert.equal(accountServiceClient({}), null);
    assert.equal(accountServiceClient({ VEIT_GROUPS_API_KEY: "k".repeat(40) }), null);
    assert.notEqual(accountServiceClient({ VEIT_GROUPS_API_KEY: "k".repeat(40), SSO_ISSUER: "https://account.example" }), null);
  });

  it("meldet die Konto-ID; Fehler halten den Login nicht auf", async () => {
    const subs: string[] = [];
    const ok = { ensureUserGrant: async (sub: string) => (subs.push(sub), { role: "user", changed: true }) } as unknown as VeitGroupsClient;
    await reportServiceUse(ok, { sub: "u1" });
    await reportServiceUse(ok, { sub: 5 });
    assert.deepEqual(subs, ["u1"]);
    const warnings: string[] = [];
    const down = { ensureUserGrant: async () => Promise.reject(new Error("down")) } as unknown as VeitGroupsClient;
    await reportServiceUse(down, { sub: "u1" }, { warn: (m) => warnings.push(m) });
    assert.equal(warnings.length, 1);
    await reportServiceUse(null, { sub: "u1" });
  });
});
