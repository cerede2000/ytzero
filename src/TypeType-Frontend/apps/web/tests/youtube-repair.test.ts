import { expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { ApiError } from "../src/lib/api";
import { watchServerEvents } from "../src/lib/server-events";
import {
  INITIAL_SERVER_STATUS,
  parseServerHello,
  serverGreeted,
  type YoutubeAccess,
  youtubeChanged,
} from "../src/lib/server-status";
import {
  isPermanentlyUnavailableError,
  resolveStreamErrorMessage,
  streamRetryNotice,
} from "../src/lib/stream-error-message";
import { repairWaiter, youtubeRefusal } from "../src/lib/youtube-repair";
import { m } from "../src/paraglide/messages.js";

function refusal(recovering?: boolean): ApiError {
  const details = recovering === undefined ? null : { recovering };
  return new ApiError("refused", 503, "provider_access_blocked", null, 2_000, details);
}

test("tells a server changing connection from a blocked one", () => {
  expect(youtubeRefusal(refusal(true))).toBe("recovering");
  expect(youtubeRefusal(refusal(false))).toBe("blocked");
  expect(youtubeRefusal(refusal())).toBeNull();
  expect(youtubeRefusal(new ApiError("x", 403, "geographic_restriction"))).toBeNull();
});

test("a refused server never marks the video unavailable", () => {
  expect(isPermanentlyUnavailableError(refusal(true))).toBe(false);
  expect(isPermanentlyUnavailableError(refusal(false))).toBe(false);
  expect(resolveStreamErrorMessage(refusal(false))).toBe(m.player_youtube_blocked());
  expect(streamRetryNotice(refusal(true), true)).toBeUndefined();
});

test("a watched page waits for the repair and a prefetch does not", () => {
  const client = new QueryClient();
  const queryKey = ["stream", "a"];
  const waiter = repairWaiter();
  client.setQueryData(queryKey, 1);
  waiter.follow(client, queryKey);
  expect(waiter.waits(refusal(true))).toBe(false);
  const stop = new QueryObserver(client, { queryKey, enabled: false }).subscribe(() => undefined);
  expect(waiter.waits(refusal(true))).toBe(true);
  expect(waiter.waits(refusal(false))).toBe(false);
  stop();
  expect(waiter.waits(refusal(true))).toBe(false);
});

test("reads the YouTube state from the hello and keeps older servers working", () => {
  expect(parseServerHello({ bootId: "a", youtube: "recovering" })?.youtube).toBe("recovering");
  expect(parseServerHello({ bootId: "a" })?.youtube).toBe("ok");
  const refused = youtubeChanged(INITIAL_SERVER_STATUS, "recovering");
  expect(refused.youtube).toBe("recovering");
  expect(serverGreeted(refused, { bootId: "a", notice: null, youtube: "ok" }).youtube).toBe("ok");
});

test("follows the YouTube state announced on the event stream", async () => {
  const realFetch = globalThis.fetch;
  const body =
    'event: youtube\ndata: {"state":"recovering"}\n\nevent: youtube\ndata: {"state":"?"}\n\nevent: youtube\ndata: {"state":"ok"}\n\n';
  globalThis.fetch = (async () => new Response(body)) as unknown as typeof fetch;
  const seen: YoutubeAccess[] = [];
  let stop: () => void = () => undefined;
  await new Promise<void>((resolve) => {
    stop = watchServerEvents({
      onHello: () => undefined,
      onNotice: () => undefined,
      onCleared: () => undefined,
      onYoutube: (access) => seen.push(access),
      onReachable: () => undefined,
      onLost: resolve,
    });
  });
  stop();
  globalThis.fetch = realFetch;
  expect(seen).toEqual(["recovering", "ok"]);
});
