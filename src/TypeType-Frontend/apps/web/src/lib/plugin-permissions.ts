import { m } from "../paraglide/messages.js";
import type { PluginPermission, PluginPolicy } from "../types/plugins";

type Texts = { name: () => string; detail: () => string };

const ADMIN: Record<Exclude<PluginPermission, "local">, Texts> = {
  playback: {
    name: m.admin_plugins_permission_playback,
    detail: m.admin_plugins_permission_playback_detail,
  },
  history: {
    name: m.admin_plugins_permission_history,
    detail: m.admin_plugins_permission_history_detail,
  },
};

const ACCOUNT: Record<string, Texts> = {
  playback: {
    name: m.settings_plugins_receives_playback,
    detail: m.settings_plugins_warning_receives,
  },
  history: {
    name: m.settings_plugins_receives_history,
    detail: m.settings_plugins_warning_history,
  },
};

export type AskedPermission = { id: PluginPermission; name: string; lines: string[] };

/** What a plugin asks the admin for, refused or not. An address is written whole: it is what the admin approves. */
export function askedPermissions(policy: PluginPolicy): AskedPermission[] {
  const asked: AskedPermission[] = [];
  for (const id of ["playback", "history"] as const) {
    if (policy[id]) asked.push({ id, name: ADMIN[id].name(), lines: [ADMIN[id].detail()] });
  }
  if (policy.local?.length) {
    const lines = policy.local.map((address) => `http://${address}`);
    asked.push({ id: "local", name: m.admin_plugins_permission_local(), lines });
  }
  return asked;
}

export function toggleDenied(
  policy: PluginPolicy,
  permission: PluginPermission,
): PluginPermission[] {
  const denied = policy.denied ?? [];
  return denied.includes(permission)
    ? denied.filter((other) => other !== permission)
    : [...denied, permission];
}

/** What a plugin gets from a user, in their words. A permission this app does not know yet keeps its own name. */
export function receivedTexts(
  permissions: string[],
): { id: string; name: string; detail: string }[] {
  return permissions.map((id) => {
    const texts = ACCOUNT[id];
    return { id, name: texts?.name() ?? id, detail: texts?.detail() ?? id };
  });
}
