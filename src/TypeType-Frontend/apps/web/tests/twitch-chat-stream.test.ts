import { afterEach, expect, test } from "bun:test";
import { chatSnapshot, subscribeChat } from "../src/lib/twitch-chat-stream";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function serve(count: number) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < count; i++) {
        const event = { type: "message", id: String(i), text: "hi", time: "" };
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
      }
    },
  });
  globalThis.fetch = (async () => new Response(body)) as unknown as typeof fetch;
}

test("a burst of messages is shown in a few updates, without losing any", async () => {
  serve(60);
  let updates = 0;
  const stop = subscribeChat("busy", () => updates++);
  await Bun.sleep(400);
  expect(chatSnapshot("busy").status).toBe("live");
  expect(chatSnapshot("busy").chat.messages.map((message) => message.id)).toEqual(
    Array.from({ length: 60 }, (_, i) => String(i)),
  );
  expect(updates).toBeLessThanOrEqual(3);
  stop();
});

test("a single message is shown at once", async () => {
  serve(1);
  const stop = subscribeChat("quiet", () => undefined);
  await Bun.sleep(50);
  expect(chatSnapshot("quiet").chat.messages).toHaveLength(1);
  stop();
});
