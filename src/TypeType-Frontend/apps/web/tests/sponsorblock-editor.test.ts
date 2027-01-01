import { afterEach, describe, expect, test } from "bun:test";
import {
  SponsorBlockError,
  submitSponsorBlockSegment,
  voteSponsorBlockSegment,
} from "../src/lib/sponsorblock-direct";
import { readSponsorBlockDraft } from "../src/lib/sponsorblock-draft";
import { draftSegment, withSentSegments } from "../src/lib/sponsorblock-segments";
import { formatSegmentTime, parseSegmentTime } from "../src/lib/sponsorblock-time";

const realFetch = globalThis.fetch;
let asked: { url: URL; init?: RequestInit }[] = [];

function answer(body: string, status = 200) {
  asked = [];
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    asked.push({ url: new URL(url), init });
    return Promise.resolve(new Response(body, { status }));
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

const submission = {
  videoId: "labvideo001",
  userId: "u".repeat(32),
  userAgent: "TypeType/1.23.0",
  durationSeconds: 300,
  draft: { startMs: 10_500, endMs: 20_000, category: "sponsor" },
};

describe("segment times", () => {
  test("read and write the same clock", () => {
    for (const ms of [0, 5_000, 61_500, 83_450, 3_723_000, 36_000_070]) {
      expect(parseSegmentTime(formatSegmentTime(ms))).toBe(ms);
    }
    expect(formatSegmentTime(83_450)).toBe("1:23.45");
    expect(formatSegmentTime(3_723_000)).toBe("1:02:03");
    expect(parseSegmentTime("1:23,5")).toBe(83_500);
  });

  test("refuse what is not a time", () => {
    for (const text of ["", "abc", "1:75", "1:2:3:4", "-5", ":30"]) {
      expect(parseSegmentTime(text)).toBeNull();
    }
  });
});

describe("drafts", () => {
  test("need an end after the start, inside the video", () => {
    expect(readSponsorBlockDraft("0:10", "0:20", "sponsor", 300)).toEqual({
      startMs: 10_000,
      endMs: 20_000,
      category: "sponsor",
    });
    expect(readSponsorBlockDraft("0:20", "0:10", "sponsor", 300)).toBeNull();
    expect(readSponsorBlockDraft("0:20", "9:00", "sponsor", 300)).toBeNull();
  });

  test("a highlight is one point", () => {
    const draft = readSponsorBlockDraft("0:10", "", "poi_highlight", 300);
    expect(draft && draftSegment(draft)).toEqual({
      startTime: 10_000,
      endTime: 10_000,
      category: "poi_highlight",
      action: "poi",
    });
  });
});

describe("what goes to SponsorBlock", () => {
  test("a segment carries the one id, the app and the length", async () => {
    answer('[{"UUID":"abc"}]');
    const saved = await submitSponsorBlockSegment(submission);
    expect(saved?.uuid).toBe("abc");
    const [{ url, init }] = asked;
    expect(url.origin + url.pathname).toBe("https://sponsor.ajay.app/api/skipSegments");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      videoID: "labvideo001",
      userID: submission.userId,
      userAgent: "TypeType/1.23.0",
      videoDuration: "300",
      startTime: "10.500",
      endTime: "20.000",
      category: "sponsor",
      actionType: "skip",
    });
    expect(init?.credentials).toBe("omit");
  });

  test("a segment it already has is no failure", async () => {
    answer("Duplicate", 409);
    expect(await submitSponsorBlockSegment(submission)).toBeNull();
  });

  test("its refusal reaches the viewer, a proxy page does not", async () => {
    answer("No valid category.", 400);
    const refused = await submitSponsorBlockSegment(submission).catch((error) => error);
    expect(refused).toBeInstanceOf(SponsorBlockError);
    expect(refused.message).toBe("No valid category.");
    answer("<html>Bad gateway</html>", 502);
    expect((await submitSponsorBlockSegment(submission).catch((error) => error)).message).toBe("");
  });

  test("votes go up, down and back", async () => {
    const types: (string | null)[] = [];
    for (const vote of ["up", "down", "none"] as const) {
      answer("");
      await voteSponsorBlockSegment({ uuid: "abc", videoId: "labvideo001" }, "me", vote);
      types.push(asked[0].url.searchParams.get("type"));
    }
    expect(types).toEqual(["1", "0", "20"]);
  });
});

test("a sent segment shows once, before and after the server lists it", () => {
  const sent = [{ startTime: 1, endTime: 2, category: "intro", action: "skip", uuid: "x" }];
  expect(withSentSegments(undefined, sent)).toEqual(sent);
  expect(withSentSegments(sent, sent)).toEqual(sent);
  expect(withSentSegments(undefined, undefined)).toBeUndefined();
});
