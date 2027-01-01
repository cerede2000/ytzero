import { authedJson } from "./authed";
import { API_BASE as BASE } from "./env";

export type SidebarLayoutItem = { id: string; visible: boolean };

export type SidebarLayout = { items: SidebarLayoutItem[] };

export type SidebarEntry<T> = { item: T; visible: boolean };

/**
 * Orders the available entries as the saved layout says. Entries the layout does not name yet, such as one a newer
 * version added, come after the saved ones in their default order and stay visible.
 */
export function arrangeSidebar<T extends { id: string }>(
  available: readonly T[],
  layout: readonly SidebarLayoutItem[],
): SidebarEntry<T>[] {
  const byId = new Map(available.map((item) => [item.id, item]));
  const saved = layout.flatMap((entry) => {
    const item = byId.get(entry.id);
    return item ? [{ item, visible: entry.visible }] : [];
  });
  const named = new Set(layout.map((entry) => entry.id));
  const added = available
    .filter((item) => !named.has(item.id))
    .map((item) => ({ item, visible: true }));
  return [...saved, ...added];
}

/**
 * The layout to save after an edit of the shown entries. Saved ids that are not shown right now, such as the admin
 * entry for a session that lost its role, keep their place after the shown ones.
 */
export function sidebarLayoutFrom<T extends { id: string }>(
  entries: readonly SidebarEntry<T>[],
  previous: readonly SidebarLayoutItem[],
): SidebarLayout {
  const shown = entries.map((entry) => ({ id: entry.item.id, visible: entry.visible }));
  const ids = new Set(shown.map((entry) => entry.id));
  return { items: [...shown, ...previous.filter((entry) => !ids.has(entry.id))] };
}

export function moveSidebarEntry<T>(entries: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= entries.length || from === to) return [...entries];
  const next = [...entries];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function fetchSidebarLayout(): Promise<SidebarLayout> {
  return authedJson(`${BASE}/settings/layouts/sidebar`);
}

export function saveSidebarLayout(layout: SidebarLayout): Promise<SidebarLayout> {
  return authedJson(`${BASE}/settings/layouts/sidebar`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(layout),
  });
}
