import { createAuthProvider, createRestAuthClient, useAuth, veitFetchJson, VeitApiError, type VeitWireUser } from "@veit/react-auth";
import { createRestAccountClient } from "@veit/react-account";
import { createRestAppSettingsClient } from "@veit/react-app-settings";
import { formatLocalizedDateTime } from "@veit/intl";
import type { LampParams } from "@lampdesigner/lamp";
import { getActiveLocale } from "./i18n/locale";

/** Die API hinter nginx (und dem Vite-Proxy): /api/v1/… */
export const API_BASE = "/api/v1";

/** Angemeldeter Nutzer, wie apps/api ihn schickt (@veit/auth-server), mit Admin-Flag. */
export type AccountUser = VeitWireUser & { is_admin: boolean };

export const authClient = createRestAuthClient<AccountUser>(API_BASE, (wire) => wire as AccountUser);
export const accountClient = createRestAccountClient(API_BASE, veitFetchJson, (iso) => formatLocalizedDateTime(getActiveLocale(), iso));
export const settingsClient = createRestAppSettingsClient(`${API_BASE}/admin/settings`, veitFetchJson);
export const AuthProvider = createAuthProvider<AccountUser>(authClient);

export function useAccount() {
  return useAuth<AccountUser>();
}

export type Visibility = "public" | "private";

/** Eine Lampe in Listen, wie GET /lamps sie schickt. */
export type LampSummary = {
  id: string;
  name: string;
  visibility: Visibility;
  hidden: boolean;
  created_at: string;
  updated_at: string;
  author: { id: string; name: string };
  is_own: boolean;
  rating: { average: number | null; count: number };
  my_rating: number | null;
  preview_url: string | null;
  remix_of: { id: string | null; name: string; available: boolean } | null;
  legacy: boolean;
  color: string;
};

export type LampDetail = LampSummary & { params: LampParams };

export type LampList = { lamps: LampSummary[]; total: number };

export type ListOptions = { scope?: "gallery" | "mine"; sort?: "new" | "top" | "old"; q?: string; limit?: number; offset?: number };

export type LampInput = { name: string; params: LampParams; visibility: Visibility; remix_of?: string | null };

const api = <T>(path: string, method = "GET", body?: unknown) => veitFetchJson<T>(`${API_BASE}${path}`, { method, body });

function listQuery(options: ListOptions): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) if (value !== undefined && value !== "") query.set(key, String(value));
  return query.toString();
}

const lampPath = (id: string) => `/lamps/${encodeURIComponent(id)}`;

export const lampsApi = {
  list: (options: ListOptions) => api<LampList>(`/lamps?${listQuery(options)}`),
  get: (id: string) => api<LampDetail>(lampPath(id)),
  create: (input: LampInput) => api<LampDetail>("/lamps", "POST", input),
  update: (id: string, patch: Partial<LampInput>) => api<LampDetail>(lampPath(id), "PUT", patch),
  remove: (id: string) => api<null>(lampPath(id), "DELETE"),
  rate: (id: string, stars: number) => api<LampDetail>(`${lampPath(id)}/rating`, "PUT", { stars }),
  unrate: (id: string) => api<LampDetail>(`${lampPath(id)}/rating`, "DELETE"),
  stlUrl: (id: string) => `${API_BASE}${lampPath(id)}/stl`,
  /** Vorschaubild aus dem Canvas (PNG), roh hochgeladen. */
  async uploadPreview(id: string, image: Blob): Promise<LampDetail> {
    const res = await fetch(`${API_BASE}${lampPath(id)}/preview`, {
      method: "PUT",
      headers: { "Content-Type": image.type || "image/png" },
      body: image,
      credentials: "same-origin",
    });
    const body = (await res.json().catch(() => ({}))) as { code?: string } & Partial<LampDetail>;
    if (!res.ok) throw new VeitApiError(res.status, body.code ?? `http_${res.status}`);
    return body as LampDetail;
  },
};

export type AdminAccount = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  email_verified_at: string | null;
  is_admin: boolean;
  created_at: string;
  lamp_count: number;
};

const admin = <T>(path: string, method = "GET", body?: unknown) => api<T>(`/admin${path}`, method, body);

export const adminApi = {
  users: () => admin<{ users: AdminAccount[]; verification_required: boolean }>("/users"),
  setVerificationRequired: (enabled: boolean) => admin<{ verification_required: boolean }>("/users/verification", "PUT", { enabled }),
  approveUser: (id: string) => admin<AdminAccount>(`/users/${id}/approve`, "POST", {}),
  setAdmin: (id: string, isAdmin: boolean) => admin<AdminAccount>(`/users/${id}/admin`, "PUT", { admin: isAdmin }),
  resetUserPassword: (id: string) => admin<{ ok: boolean }>(`/users/${id}/password-reset`, "POST", {}),
  deleteUser: (id: string) => admin<null>(`/users/${id}`, "DELETE"),
  lamps: (options: { q?: string; limit?: number; offset?: number }) => admin<LampList>(`/lamps?${listQuery(options)}`),
  setHidden: (id: string, hidden: boolean) => admin<LampDetail>(`${lampPath(id)}/hidden`, "PUT", { hidden }),
  mail: () => admin<{ smtp_from_env: boolean }>("/mail"),
  /** Test-Mail mit den gültigen SMTP-Einstellungen an den angemeldeten Admin. */
  testMail: () => admin<{ ok: boolean }>("/settings/test-mail", "POST", {}),
};
