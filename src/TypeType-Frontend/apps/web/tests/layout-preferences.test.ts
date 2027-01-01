import { expect, test } from "bun:test";
import { relatedVideoThumbnailClassName, videoGridClassName } from "../src/lib/layout-preferences";

test("auto and four-column grids keep the existing responsive layout", () => {
  expect(videoGridClassName(0)).toContain("lg:grid-cols-4");
  expect(videoGridClassName(4)).toContain("lg:grid-cols-4");
});

test("five and six-column grids increase the desktop density", () => {
  expect(videoGridClassName(5)).toContain("lg:grid-cols-5");
  expect(videoGridClassName(6)).toContain("xl:grid-cols-6");
});

test("the seven-column grid reaches seven cards on wide screens only", () => {
  expect(videoGridClassName(7)).toContain("2xl:grid-cols-7");
  expect(videoGridClassName(7)).toContain("xl:grid-cols-6");
});

test("related thumbnails follow the card width on desktop", () => {
  expect(relatedVideoThumbnailClassName("default")).toBe("w-40 sm:w-48 lg:w-[37%]");
  expect(relatedVideoThumbnailClassName("large")).toBe("w-48 sm:w-56 lg:w-[44%]");
});
