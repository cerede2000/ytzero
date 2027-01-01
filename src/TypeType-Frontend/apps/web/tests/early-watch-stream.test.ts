import { describe, expect, test } from "bun:test";
import { earlyWatchStream, pressedWatchStream } from "../src/lib/early-watch-stream";

const ORIGIN = "https://tube.example";
const PRESS = {
  pointerType: "mouse",
  button: 0,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
};

describe("early watch stream", () => {
  test("asks for the stream of a watch link as soon as the location changes", () => {
    expect(earlyWatchStream("/watch", { v: "sm46976467" }, true)?.url).toBe(
      "https://www.nicovideo.jp/watch/sm46976467",
    );
    expect(earlyWatchStream("/watch", { v: " BV1Xx4c6tEKM " }, true)?.url).toContain(
      "BV1Xx4c6tEKM",
    );
  });

  test("leaves the stream to the watch page before the session is known", () => {
    expect(earlyWatchStream("/watch", { v: "sm46976467" }, false)).toBeNull();
    expect(earlyWatchStream("/watch", { v: "" }, true)).toBeNull();
    expect(earlyWatchStream("/search", { v: "sm46976467" }, true)).toBeNull();
  });

  test("starts at the time of the link", () => {
    expect(earlyWatchStream("/watch", { v: "aqz-KE-bpKQ", t: "1m5s" }, true)?.startSeconds).toBe(
      65,
    );
    expect(earlyWatchStream("/watch", { v: "aqz-KE-bpKQ" }, true)?.startSeconds).toBe(0);
  });

  test("prepares the video under the main mouse button", () => {
    const link = { href: `${ORIGIN}/watch?v=aqz-KE-bpKQ&t=12`, target: "" };
    const pressed = pressedWatchStream(PRESS, link, ORIGIN, true);
    expect(pressed?.url).toContain("aqz-KE-bpKQ");
    expect(pressed?.startSeconds).toBe(12);
  });

  test("prepares nothing for a press that does not open a video here", () => {
    const link = { href: `${ORIGIN}/watch?v=aqz-KE-bpKQ`, target: "" };
    expect(pressedWatchStream({ ...PRESS, pointerType: "touch" }, link, ORIGIN, true)).toBeNull();
    expect(pressedWatchStream({ ...PRESS, button: 1 }, link, ORIGIN, true)).toBeNull();
    expect(pressedWatchStream({ ...PRESS, ctrlKey: true }, link, ORIGIN, true)).toBeNull();
    expect(pressedWatchStream(PRESS, { ...link, target: "_blank" }, ORIGIN, true)).toBeNull();
    expect(pressedWatchStream(PRESS, null, ORIGIN, true)).toBeNull();
    expect(pressedWatchStream(PRESS, link, ORIGIN, false)).toBeNull();
    const elsewhere = { href: "https://example.com/watch?v=aqz-KE-bpKQ", target: "" };
    expect(pressedWatchStream(PRESS, elsewhere, ORIGIN, true)).toBeNull();
    expect(
      pressedWatchStream(PRESS, { href: `${ORIGIN}/channel?url=x`, target: "" }, ORIGIN, true),
    ).toBeNull();
  });
});
