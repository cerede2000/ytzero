import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminPluginPermissions } from "../src/components/admin-plugin-permissions";
import { askedPermissions, receivedTexts, toggleDenied } from "../src/lib/plugin-permissions";
import type { PluginPolicy } from "../src/types/plugins";

const policy: PluginPolicy = {
  fetch: [],
  media: [],
  urls: [],
  anyMedia: false,
  playback: true,
  history: true,
  local: ["10.0.0.5:8000"],
};

test("the admin answers each permission a plugin asks for, with local addresses written whole", () => {
  expect(askedPermissions(policy).map(({ id }) => id)).toEqual(["playback", "history", "local"]);
  expect(askedPermissions(policy)[2].lines).toEqual(["http://10.0.0.5:8000"]);
  expect(askedPermissions({ ...policy, playback: false, history: false, local: [] })).toEqual([]);
  expect(toggleDenied(policy, "history")).toEqual(["history"]);
  expect(toggleDenied({ ...policy, denied: ["history", "local"] }, "history")).toEqual(["local"]);
});

test("a refused permission shows as off, next to how often it was used", () => {
  const html = renderToStaticMarkup(
    <AdminPluginPermissions
      policy={{ ...policy, denied: ["history"] }}
      usage={{ users: 3, permissions: { history: { calls: 12, refused: 4 } } }}
      pending={false}
      onToggle={() => {}}
    />,
  );
  const switches = [...html.matchAll(/aria-label="([^"]+)" aria-checked="(\w+)"/g)];

  expect(switches.map(([, name, checked]) => [name, checked])).toEqual([
    ["What users play", "true"],
    ["Watch history", "false"],
    ["Addresses on your network", "true"],
  ]);
  expect(html).toContain("12 uses · 4 refused");
  expect(html).toContain("Users who turned it on: 3");
});

test("a permission newer than the app keeps its own name instead of disappearing", () => {
  expect(receivedTexts(["history", "later"]).map(({ name }) => name)).toEqual([
    "Your watch history",
    "later",
  ]);
});
