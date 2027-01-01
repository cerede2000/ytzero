import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountPluginFields } from "../src/settings/account-plugin-fields";
import type { AccountPlugin } from "../src/types/plugins";

function plugin(over: Partial<AccountPlugin> = {}): AccountPlugin {
  return {
    id: "dev.example.status",
    name: "Status",
    description: "",
    version: "1.0.0",
    tier: "community",
    receives: ["playback"],
    fetch: [],
    sockets: ["gateway.example.com"],
    fields: [
      { key: "name", label: "Name", type: "string" },
      { key: "token", label: "Token", type: "secret" },
    ],
    enabled: true,
    values: { name: "me" },
    secretsSet: { token: true },
    canStoreSecrets: true,
    ...over,
  };
}

test("a stored secret stays an empty password field the user can only replace or clear", () => {
  const html = renderToStaticMarkup(
    <AccountPluginFields plugin={plugin()} pending={false} onSave={() => {}} />,
  );
  const secret = html.match(/<input type="password"[^>]*>/)?.[0] ?? "";

  expect(secret).toContain('value=""');
  expect(secret).toContain('autoComplete="off"');
  expect(html).toContain('value="me"');
  expect(html).toContain("Clear");
});

test("secret fields are locked while the server has no key to seal them", () => {
  const html = renderToStaticMarkup(
    <AccountPluginFields
      plugin={plugin({ canStoreSecrets: false, secretsSet: {} })}
      pending={false}
      onSave={() => {}}
    />,
  );

  expect(html.match(/<input type="password"[^>]*>/)?.[0]).toContain("disabled");
  expect(html).not.toContain("Clear");
});
