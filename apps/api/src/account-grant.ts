import { createVeitGroupsClient, ensureVeitUserGrantOnLogin, type VeitGrantLogger, type VeitGroupsClient } from "@veit/groups";

/**
 * Nutzung ans zentrale Konto melden: Der Dienst ist offen (keine Pflichtrolle), also bekäme niemand von selbst eine
 * Rolle im Projekt, und das Konto zeigte ihn unter „Verbundene Dienste“ als „Noch nicht genutzt“. Beim Login fragt der
 * Dienst das Konto, der Person die Standardrolle (`defaultRole` in veit-konto/config/services.json) zu geben.
 *
 * VEIT_GROUPS_API_KEY (Dienst-Schlüssel, von veit-konto/scripts/provision.ts in STATE_DIR/env) und VEIT_GROUPS_URL
 * (Ursprung des Kontos, Standard SSO_ISSUER). Ohne Schlüssel passiert nichts; Fehler halten den Login nie auf.
 */
export function accountServiceClient(env: NodeJS.ProcessEnv = process.env): VeitGroupsClient | null {
  const apiKey = env.VEIT_GROUPS_API_KEY?.trim() ?? "";
  const baseUrl = env.VEIT_GROUPS_URL?.trim() || env.SSO_ISSUER?.trim() || "";
  if (!apiKey || !/^https?:\/\//.test(baseUrl)) return null;
  return createVeitGroupsClient({ baseUrl, apiKey });
}

/** Für `onLogin`: wirft nie. */
export async function reportServiceUse(client: VeitGroupsClient | null, claims: Record<string, unknown>, log?: VeitGrantLogger): Promise<void> {
  await ensureVeitUserGrantOnLogin(client, typeof claims.sub === "string" ? claims.sub : "", log);
}
