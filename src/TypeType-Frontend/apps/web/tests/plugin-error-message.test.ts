import { expect, test } from "bun:test";
import { ApiError } from "../src/lib/api";
import { resolvePluginErrorMessage } from "../src/lib/plugin-error-message";
import { resolveStreamErrorMessage } from "../src/lib/stream-error-message";

function pluginFailure(
  code: string,
  plugin: unknown = { id: "video.typetype.peertube", name: "PeerTube" },
) {
  return new ApiError(code, 502, code, "req-1", null, { code, source: "upstream", plugin });
}

test("names the plugin or the site it reads, never TypeType, for every plugin failure", () => {
  expect(resolvePluginErrorMessage(pluginFailure("upstream_unavailable"))).toBe(
    "The site PeerTube reads from is not answering right now.",
  );
  expect(resolvePluginErrorMessage(pluginFailure("plugin_invalid_output"))).toBe(
    "PeerTube failed on this request. The problem is in the plugin, not in TypeType.",
  );
  expect(resolveStreamErrorMessage(pluginFailure("plugin_timeout"))).toBe(
    "PeerTube took too long to answer. Try again in a moment.",
  );
});

test("leaves failures without a plugin to the usual stream messages", () => {
  expect(resolvePluginErrorMessage(pluginFailure("upstream_unavailable", null))).toBeNull();
  expect(resolvePluginErrorMessage(new ApiError("x", 500, "plugin_error"))).toBeNull();
  expect(resolvePluginErrorMessage(pluginFailure("content_unavailable"))).toBeNull();
});
