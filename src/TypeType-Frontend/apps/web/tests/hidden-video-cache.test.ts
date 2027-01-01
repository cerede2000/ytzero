import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { hideFromCache } from "../src/lib/hidden-video-cache";

const A = "https://www.youtube.com/watch?v=a";
const B = "https://www.youtube.com/watch?v=b";
const pages = <P>(...list: P[]) => ({ pages: list, pageParams: [] });

function client() {
  const qc = new QueryClient();
  qc.setQueryData(["history", ""], pages({ items: [{ url: A }, { url: B }], total: 2 }));
  qc.setQueryData(["subscription-feed"], pages({ videos: [{ url: A }], nextpage: null }));
  qc.setQueryData(
    ["subscription-feed", "group"],
    pages({ videos: [{ url: A }, { url: B }], nextpage: null }),
  );
  qc.setQueryData(
    ["home-recommendations", "v2", 0, "auto", "me"],
    pages({
      items: [],
      rows: [
        { id: "c", reason: "continue", videoUrls: [A, B] },
        { id: "t", reason: "topic", videoUrls: [A] },
      ],
    }),
  );
  return qc;
}

// biome-ignore lint/suspicious/noExplicitAny: the cached pages are read as plain data.
const page = (qc: QueryClient, key: unknown[]) => (qc.getQueryData(key) as any).pages[0];

describe("hideFromCache", () => {
  test("takes a video out of Continue watching only", () => {
    const qc = client();
    const restore = hideFromCache(qc, "continue", A);
    expect(page(qc, ["history", ""]).items).toEqual([
      { url: A, hiddenFromContinue: true },
      { url: B },
    ]);
    const rows = page(qc, ["home-recommendations", "v2", 0, "auto", "me"]).rows;
    expect(rows.map((row: { videoUrls: string[] }) => row.videoUrls)).toEqual([[B], [A]]);
    expect(page(qc, ["subscription-feed"]).videos).toHaveLength(1);
    restore();
    expect(page(qc, ["history", ""]).items[0]).toEqual({ url: A });
  });

  test("takes a video out of every subscription feed", () => {
    const qc = client();
    const restore = hideFromCache(qc, "subscriptions", A);
    expect(page(qc, ["subscription-feed"]).videos).toEqual([]);
    expect(page(qc, ["subscription-feed", "group"]).videos).toEqual([{ url: B }]);
    expect(page(qc, ["history", ""]).items[0]).toEqual({ url: A });
    restore();
    expect(page(qc, ["subscription-feed"]).videos).toEqual([{ url: A }]);
  });
});
