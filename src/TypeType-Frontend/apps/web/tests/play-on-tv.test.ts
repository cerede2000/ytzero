import { afterEach, expect, mock, test } from "bun:test";

const { fetchTvs, playOnTv } = await import("../src/lib/api-remote");
const { tvStartPosition } = await import("../src/lib/tv-start-position");
const { useAuthStore } = await import("../src/stores/auth-store");

const originalFetch = globalThis.fetch;
const me = {
  id: "user-1",
  role: "USER" as const,
  publicUsername: "tester",
  bio: null,
  avatarUrl: null,
  avatarType: null,
  avatarCode: null,
};

function answer(status: number, body: string | null = null) {
  const calls: { url: string; body: unknown }[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return new Response(body, { status });
  }) as unknown as typeof fetch;
  return calls;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  useAuthStore.getState().setSignedOut();
});

test("a server without the remote has no TV", async () => {
  useAuthStore.getState().setSession("user-token", me);
  answer(404);
  expect(await fetchTvs()).toEqual([]);
});

test("the video leaves with its place, or without one", async () => {
  useAuthStore.getState().setSession("user-token", me);
  const calls = answer(204);
  await playOnTv("tv-1234567890", "https://www.youtube.com/watch?v=x", 150_000);
  await playOnTv("tv-1234567890", "https://www.youtube.com/watch?v=x");
  expect(calls[0].url).toEndWith("/remote/devices/tv-1234567890/commands");
  expect(calls.map((call) => call.body)).toEqual([
    { kind: "open", url: "https://www.youtube.com/watch?v=x", positionMs: 150_000 },
    { kind: "open", url: "https://www.youtube.com/watch?v=x" },
  ]);
});

test("a TV that left is told apart from a failure", async () => {
  useAuthStore.getState().setSession("user-token", me);
  answer(404);
  await expect(playOnTv("tv-1234567890", "https://youtu.be/x")).rejects.toMatchObject({
    status: 404,
  });
});

test("only a place worth keeping is sent", () => {
  expect(tvStartPosition(150_400.6, 600, false)).toBe(150_401);
  expect(tvStartPosition(150_000, 0, false)).toBe(150_000);
  expect(tvStartPosition(1_000, 600, false)).toBeUndefined();
  expect(tvStartPosition(599_000, 600, false)).toBeUndefined();
  expect(tvStartPosition(150_000, 600, true)).toBeUndefined();
  expect(tvStartPosition(Number.NaN, 600, false)).toBeUndefined();
});
