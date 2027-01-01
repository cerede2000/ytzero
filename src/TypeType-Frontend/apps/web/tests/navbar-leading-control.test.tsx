import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NavbarLeadingControl } from "../src/components/navbar-leading-control";

function buttons(props: { showBackButton: boolean; hasTabBar: boolean }) {
  const html = renderToStaticMarkup(
    <NavbarLeadingControl
      authPage={false}
      onBack={() => {}}
      onToggleSidebar={() => {}}
      {...props}
    />,
  );
  return html.match(/lucide-[a-z-]+/g) ?? [];
}

test("the tab bar already opens the menu, so the top bar shows no second one", () => {
  expect(buttons({ showBackButton: false, hasTabBar: true })).toEqual([]);
  expect(buttons({ showBackButton: true, hasTabBar: true })).toEqual(["lucide-chevron-left"]);
  expect(buttons({ showBackButton: false, hasTabBar: false })).toEqual(["lucide-menu"]);
});
