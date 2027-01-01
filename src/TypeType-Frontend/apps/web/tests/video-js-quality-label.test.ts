import { afterEach, expect, test } from "bun:test";
import type { MediaVideoRendition } from "@videojs/react";
import { renditionLabel } from "../src/lib/video-js-quality-label";
import { useSabrQualityStore } from "../src/stores/sabr-quality-store";

const initial = useSabrQualityStore.getState();
afterEach(() => useSabrQualityStore.setState(initial, true));

const rendition = (id: string, width: number, height: number): MediaVideoRendition => ({
  id,
  width,
  height,
  selected: false,
});

test("names a wide YouTube quality by its tier, not by the height of the picture", () => {
  useSabrQualityStore.setState({
    options: [{ itag: 137, label: "1080p", width: 1920, height: 960 }],
  } as Partial<typeof initial>);
  expect(renditionLabel(rendition("137", 1920, 960))).toBe("1080p");
});

test("keeps the height of a stream YouTube did not name", () => {
  expect(renditionLabel(rendition("0", 1664, 936))).toBe("936p");
});
