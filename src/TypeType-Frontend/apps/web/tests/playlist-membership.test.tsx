import { afterEach, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { usePlaylistMembership } from "../src/hooks/use-playlists";
import type { PlaylistItem, PlaylistVideoItem } from "../src/types/user";

const clients: QueryClient[] = [];
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

function video(url: string, position: number): PlaylistVideoItem {
  return {
    id: url,
    url,
    title: url,
    thumbnail: "",
    duration: 60,
    position,
    watchPosition: 0,
    watched: false,
    progressUpdatedAt: 0,
  };
}

function playlist(id: string, videos: PlaylistVideoItem[]): PlaylistItem {
  return { id, name: id, description: "", videos, videoCount: videos.length, createdAt: 0 };
}

const first = "https://www.youtube.com/watch?v=first";
const second = "https://www.youtube.com/watch?v=second";

function membership(details: PlaylistItem[], ids: string[], url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  // The list endpoint carries only each playlist's first video.
  client.setQueryData(
    ["playlists"],
    details.map((p) => ({ ...p, videos: p.videos?.slice(0, 1) })),
  );
  for (const p of details) client.setQueryData(["playlists", p.id], p);

  const result: Record<string, boolean | undefined> = {};
  function Read(): null {
    const isIn = usePlaylistMembership(ids, true);
    for (const id of ids) result[id] = isIn(id, url);
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Read />
    </QueryClientProvider>,
  );
  return result;
}

test("finds a video that is not the playlist's first one", () => {
  const result = membership(
    [playlist("games", [video(first, 0), video(second, 1)])],
    ["games"],
    second,
  );

  expect(result.games).toBe(true);
});

test("reports a video that is not in the playlist as absent", () => {
  const result = membership([playlist("games", [video(first, 0)])], ["games"], second);

  expect(result.games).toBe(false);
});

test("is unknown until a playlist's videos have loaded", () => {
  const result = membership([], ["not-loaded"], second);

  expect(result["not-loaded"]).toBeUndefined();
});
