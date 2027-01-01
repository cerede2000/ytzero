import { m } from "../paraglide/messages.js";
import type { PluginPolicy } from "../types/plugins";
import { ApiError } from "./api";

// The server answers a change that widens what a plugin may reach with the policy to approve; the change is
// sent again with that policy once the administrator agrees.
export function approvalPolicy(error: unknown): PluginPolicy | null {
  if (!(error instanceof ApiError) || error.code !== "plugin_approval_required") return null;
  const policy = error.details?.policy;
  return policy && typeof policy === "object" ? (policy as PluginPolicy) : null;
}

export function adminPluginErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return m.admin_plugins_error_unknown();
  switch (error.code) {
    case "community_warning_not_acknowledged":
      return m.admin_plugins_error_acknowledge();
    case "plugin_no_previous_version":
      return m.admin_plugins_error_no_previous();
    case "plugins_off":
      return m.admin_plugins_error_off();
    case "plugin_not_installed":
      return m.admin_plugins_error_not_installed();
    case "plugin_host_taken": {
      const plugin = error.details?.plugin;
      const name =
        plugin && typeof plugin === "object" && "name" in plugin && typeof plugin.name === "string"
          ? plugin.name
          : "";
      const host = typeof error.details?.host === "string" ? error.details.host : "";
      return m.admin_plugins_error_host_taken({ host, plugin: name });
    }
    case "plugin_change_failed":
      return m.admin_plugins_error_change({ detail: error.message });
  }
  return m.admin_plugins_error_unknown();
}
