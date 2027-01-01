import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { HistoryItem } from "../types/user";

export type HistoryPageData = {
  items: HistoryItem[];
  total: number;
};

export type HistoryPagesData = InfiniteData<HistoryPageData, number>;

// A video watched on several days has one line per day, and they all share its progress.
function updateItems(items: HistoryItem[], videoUrl: string, progress: number): HistoryItem[] {
  const moved = (item: HistoryItem) => item.url === videoUrl && item.progress !== progress;
  if (!items.some(moved)) return items;
  return items.map((item) => (moved(item) ? { ...item, progress } : item));
}

export function updateHistoryPageProgress(
  data: HistoryPageData | undefined,
  videoUrl: string,
  positionMs: number,
): HistoryPageData | undefined {
  if (!data) return data;
  const items = updateItems(data.items, videoUrl, Math.max(0, Math.round(positionMs / 1000)));
  return items === data.items ? data : { ...data, items };
}

export function updateHistoryPagesProgress(
  data: HistoryPagesData | undefined,
  videoUrl: string,
  positionMs: number,
): HistoryPagesData | undefined {
  if (!data) return data;
  const pages = data.pages.map(
    (page) => updateHistoryPageProgress(page, videoUrl, positionMs) ?? page,
  );
  return pages.every((page, index) => page === data.pages[index]) ? data : { ...data, pages };
}

export function updateHistoryProgress(client: QueryClient, videoUrl: string, positionMs: number) {
  client.setQueriesData<HistoryPagesData>({ queryKey: ["history"] }, (data) =>
    updateHistoryPagesProgress(data, videoUrl, positionMs),
  );
  client.setQueriesData<HistoryPageData>({ queryKey: ["history-filtered"] }, (data) =>
    updateHistoryPageProgress(data, videoUrl, positionMs),
  );
}
