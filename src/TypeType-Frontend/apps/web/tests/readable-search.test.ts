import { expect, test } from "bun:test";
import { defaultParseSearch } from "@tanstack/react-router";
import { stringifyReadableSearch } from "../src/lib/readable-search";

test("writes plugin watch params without escaping slashes and colons", () => {
  expect(stringifyReadableSearch({ v: "framatube.org/w/eJnnfc8qq5LkqM6vFuHWPe", t: 30 })).toBe(
    "?v=framatube.org/w/eJnnfc8qq5LkqM6vFuHWPe&t=30",
  );
});

test("reads back what it writes, and old escaped links the same way", () => {
  const search = { v: "peertube.example:8443/videos/watch/9c9de5e8", q: "a & b" };
  expect(defaultParseSearch(stringifyReadableSearch(search))).toEqual(search);
  expect(defaultParseSearch("?v=framatube.org%2Fw%2FeJnn")).toEqual({ v: "framatube.org/w/eJnn" });
});
