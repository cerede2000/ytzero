import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { isProgressCurrent, progressQueryOptions } from "../src/hooks/use-progress";
import { useAuthStore } from "../src/stores/auth-store";

const originalFetch = globalThis.fetch;
const viewer = { authReady: true, isAuthed: true, userId: "viewer" };
const url = "https://www.twitch.tv/videos/1";
let calls = 0;
let client: QueryClient;

beforeEach(() => {
  calls = 0;
  client = new QueryClient();
  useAuthStore.setState({ token: "progress-second-reader-test", me: { id: "viewer" } as never });
  globalThis.fetch = (async () => {
    calls++;
    return Response.json({ videoUrl: url, position: 600_000, updatedAt: 1 });
  }) as unknown as typeof fetch;
});

afterEach(() => {
  client.clear();
  setSystemTime();
  globalThis.fetch = originalFetch;
  useAuthStore.getState().setSignedOut();
});

function reader() {
  const observer = new QueryObserver(client, progressQueryOptions(url, viewer));
  observer.subscribe(() => {});
  return observer;
}

async function settled(observer: ReturnType<typeof reader>) {
  while (!isProgressCurrent(observer.getCurrentResult())) await Bun.sleep(1);
  return observer.getCurrentResult().data?.position;
}

test("a second reader starts from the position the first one just fetched", async () => {
  expect(await settled(reader())).toBe(600_000);
  const second = reader().getCurrentResult();
  expect(isProgressCurrent(second)).toBe(true);
  expect(second.data?.position).toBe(600_000);
  expect(calls).toBe(1);
});

test("a position fetched long ago is asked again before it is used", async () => {
  await settled(reader());
  setSystemTime(new Date(Date.now() + 60_000));
  const late = reader();
  expect(isProgressCurrent(late.getCurrentResult())).toBe(false);
  await settled(late);
  expect(calls).toBe(2);
});
