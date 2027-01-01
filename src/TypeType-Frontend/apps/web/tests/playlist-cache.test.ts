import { expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { holdPlaylist, PLAYLISTS_KEY, refreshPlaylist } from "../src/lib/playlist-cache";

function watch(client: QueryClient, key: string[], loads: string[], answer: () => Promise<string>) {
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: () => {
      loads.push(key.join("/"));
      return answer();
    },
  });
  return observer.subscribe(() => {});
}

test("a changed playlist loads again with the list, the others stay", async () => {
  const client = new QueryClient();
  const loads: string[] = [];
  const stops = [PLAYLISTS_KEY, [...PLAYLISTS_KEY, "a"], [...PLAYLISTS_KEY, "b"]].map((key) =>
    watch(client, key, loads, async () => "videos"),
  );
  await Bun.sleep(5);
  loads.length = 0;
  await refreshPlaylist(client, "a");
  expect(loads.sort()).toEqual(["playlists", "playlists/a"]);
  for (const stop of stops) stop();
  client.clear();
});

test("a click leaves the playlists still loading alone", async () => {
  const client = new QueryClient();
  const other = [...PLAYLISTS_KEY, "b"];
  const stop = watch(client, other, [], async () => {
    await Bun.sleep(20);
    return "videos";
  });
  await holdPlaylist(client, "a");
  await Bun.sleep(40);
  expect(client.getQueryData<string>(other)).toBe("videos");
  stop();
  client.clear();
});
