import { expect, test } from "bun:test";
import { ApiError } from "../src/lib/api";
import { adminPluginErrorMessage } from "../src/lib/plugin-admin-error";
import { m } from "../src/paraglide/messages.js";

test("names the plugin that already owns the links of a host", () => {
  const error = new ApiError("links taken", 409, "plugin_host_taken", "req", null, {
    host: "videos.example.org",
    plugin: { id: "dev.typetype.fixture", name: "Fixture", version: "1.0.0" },
  });
  expect(adminPluginErrorMessage(error)).toBe(
    m.admin_plugins_error_host_taken({ host: "videos.example.org", plugin: "Fixture" }),
  );
});
