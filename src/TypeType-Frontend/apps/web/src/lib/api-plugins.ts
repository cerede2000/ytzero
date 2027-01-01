import type {
  InstalledPlugin,
  PluginCatalog,
  PluginPermission,
  PluginPolicy,
  PluginSource,
} from "../types/plugins";
import { authedJson } from "./authed";
import { API_BASE as BASE } from "./env";

const JSON_HEADERS = { "Content-Type": "application/json" };

function post(path: string, body?: unknown): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins${path}`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body ?? {}),
  });
}

function pluginPath(id: string, action: string) {
  return `/${encodeURIComponent(id)}/${action}`;
}

export function fetchInstalledPlugins(): Promise<InstalledPlugin[]> {
  return authedJson(`${BASE}/admin/plugins`);
}

export function fetchPluginCatalog(query: string): Promise<PluginCatalog> {
  const search = new URLSearchParams({ q: query });
  return authedJson(`${BASE}/admin/plugins/catalog?${search}`);
}

export function fetchPluginSources(): Promise<PluginSource[]> {
  return authedJson(`${BASE}/admin/plugins/sources`);
}

export function setPluginSource(
  url: string,
  enabled: boolean,
  acknowledgeWarning: boolean,
): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins/sources`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ url, enabled, acknowledgeWarning }),
  });
}

export function installPlugin(id: string, approve: PluginPolicy | null) {
  return post("/install", { id, approve });
}

export function updatePlugin(id: string, approve: PluginPolicy | null) {
  return post(pluginPath(id, "update"), { approve });
}

export function rollbackPlugin(id: string) {
  return post(pluginPath(id, "rollback"));
}

export function setPluginEnabled(id: string, enabled: boolean) {
  return post(pluginPath(id, enabled ? "enable" : "disable"));
}

export function savePluginSettings(
  id: string,
  settings: Record<string, unknown>,
  approve: PluginPolicy | null,
): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins${pluginPath(id, "settings")}`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ settings, approve }),
  });
}

export function setDeniedPermissions(
  id: string,
  denied: PluginPermission[],
): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins${pluginPath(id, "permissions")}`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ denied }),
  });
}

export function removePlugin(id: string): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function fetchPluginSystem(): Promise<{ enabled: boolean }> {
  return authedJson(`${BASE}/admin/plugins/system`);
}

export function setPluginSystem(enabled: boolean): Promise<{ ok: boolean }> {
  return authedJson(`${BASE}/admin/plugins/system`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ enabled }),
  });
}
