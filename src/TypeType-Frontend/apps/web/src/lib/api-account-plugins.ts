import type { AccountPlugin, AccountPluginChange } from "../types/plugins";
import { apiErrorFromResponse } from "./api";
import { authed, authedJson } from "./authed";
import { API_BASE as BASE } from "./env";

function pluginUrl(id: string) {
  return `${BASE}/plugins/account/${encodeURIComponent(id)}`;
}

async function expectSaved(res: Response): Promise<void> {
  if (res.ok) return;
  throw apiErrorFromResponse(res, await res.json().catch(() => null));
}

export function fetchAccountPlugins(): Promise<AccountPlugin[]> {
  return authedJson(`${BASE}/plugins/account`);
}

export async function saveAccountPlugin(id: string, change: AccountPluginChange): Promise<void> {
  const res = await authed(pluginUrl(id), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
  await expectSaved(res);
}

export async function removeAccountPlugin(id: string): Promise<void> {
  await expectSaved(await authed(pluginUrl(id), { method: "DELETE" }));
}
