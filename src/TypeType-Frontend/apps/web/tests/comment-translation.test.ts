import { expect, test } from "bun:test";
import { canTranslateComment } from "../src/lib/comment-translation";

const YOUTUBE = "https://www.youtube.com/watch?v=oTupgrHS4GU";

test("offers the translation of a YouTube comment with words", () => {
  expect(canTranslateComment("Merci beaucoup", YOUTUBE)).toBe(true);
  expect(canTranslateComment("すごい", YOUTUBE)).toBe(true);
});

test("does not offer it when there is nothing to translate", () => {
  expect(canTranslateComment("😂😂<br>12:34", YOUTUBE)).toBe(false);
  expect(canTranslateComment("&lt;3 https://example.org/page", YOUTUBE)).toBe(false);
  expect(canTranslateComment('<a href="https://example.org">1:23</a>', YOUTUBE)).toBe(false);
});

test("does not send the comments of other services to YouTube", () => {
  expect(canTranslateComment("太好看了", "https://www.bilibili.com/video/BV1Vx421976K")).toBe(
    false,
  );
  expect(canTranslateComment("Hello", "https://peertube.example.org/w/abc")).toBe(false);
});
