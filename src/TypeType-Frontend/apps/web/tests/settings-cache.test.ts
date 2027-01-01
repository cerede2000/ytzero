import { beforeEach, expect, test } from "bun:test";
import { readCachedSettings, writeCachedSettings } from "../src/hooks/use-current-settings";

beforeEach(() => localStorage.clear());

test("every reader gets the same stored settings until they change", () => {
  writeCachedSettings({ ...readCachedSettings("viewer"), volume: 0.4 }, "viewer");
  const first = readCachedSettings("viewer");
  expect(first.volume).toBe(0.4);
  expect(readCachedSettings("viewer")).toBe(first);
  writeCachedSettings({ ...first, volume: 0.8 }, "viewer");
  expect(readCachedSettings("viewer").volume).toBe(0.8);
});

test("another account never reads them", () => {
  writeCachedSettings({ ...readCachedSettings("viewer"), volume: 0.4 }, "viewer");
  expect(readCachedSettings("someone-else").volume).toBe(1);
  expect(readCachedSettings(null).volume).toBe(1);
});
