import { m } from "../paraglide/messages.js";
import { ApiError } from "./api";

// Plugin failures carry the plugin that answered, so every message names who is at fault: the plugin or the
// site it reads, never TypeType.
export function resolvePluginErrorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError) || !error.code) return null;
  const plugin = error.details?.plugin;
  const name =
    plugin && typeof plugin === "object" && "name" in plugin && typeof plugin.name === "string"
      ? plugin.name
      : null;
  if (!name) return null;
  switch (error.code) {
    case "plugin_timeout":
      return m.plugin_error_timeout({ plugin: name });
    case "plugin_error":
    case "plugin_invalid_output":
      return m.plugin_error_failed({ plugin: name });
    case "plugin_disabled":
      return m.plugin_error_paused({ plugin: name });
    case "plugin_bad_input":
      return m.plugin_error_bad_input({ plugin: name });
    case "plugin_unsupported":
      return m.plugin_error_unsupported({ plugin: name });
    case "upstream_unavailable":
      return m.plugin_error_upstream_unavailable({ plugin: name });
    case "upstream_not_found":
      return m.plugin_error_upstream_not_found({ plugin: name });
    case "upstream_blocked":
      return m.plugin_error_upstream_blocked({ plugin: name });
  }
  return null;
}
