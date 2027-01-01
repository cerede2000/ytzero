import { describe, expect, it } from "bun:test";
import { arrangeSidebar, moveSidebarEntry, sidebarLayoutFrom } from "../src/lib/sidebar-layout";

const items = [{ id: "home" }, { id: "shorts" }, { id: "subscriptions" }, { id: "settings" }];

describe("sidebar layout", () => {
  it("keeps the default order without a saved layout", () => {
    expect(arrangeSidebar(items, []).map((e) => e.item.id)).toEqual([
      "home",
      "shorts",
      "subscriptions",
      "settings",
    ]);
  });

  it("follows the saved order and hides what the viewer hid", () => {
    const entries = arrangeSidebar(items, [
      { id: "subscriptions", visible: true },
      { id: "shorts", visible: false },
      { id: "home", visible: true },
    ]);
    expect(entries.map((e) => [e.item.id, e.visible])).toEqual([
      ["subscriptions", true],
      ["shorts", false],
      ["home", true],
      ["settings", true],
    ]);
  });

  it("skips saved ids that are not available", () => {
    const entries = arrangeSidebar(items, [
      { id: "admin-console", visible: true },
      { id: "home", visible: true },
    ]);
    expect(entries[0].item.id).toBe("home");
    expect(entries).toHaveLength(4);
  });

  it("keeps the place of saved entries that are not shown when saving", () => {
    const entries = arrangeSidebar(items, [{ id: "admin-console", visible: true }]);
    const saved = sidebarLayoutFrom(moveSidebarEntry(entries, 3, 0), [
      { id: "admin-console", visible: true },
    ]);
    expect(saved.items.map((e) => e.id)).toEqual([
      "settings",
      "home",
      "shorts",
      "subscriptions",
      "admin-console",
    ]);
  });

  it("does not move past either end", () => {
    expect(moveSidebarEntry(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveSidebarEntry(["a", "b"], 1, 2)).toEqual(["a", "b"]);
    expect(moveSidebarEntry(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
  });
});
