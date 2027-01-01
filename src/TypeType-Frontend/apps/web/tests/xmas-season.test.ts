import { describe, expect, test } from "bun:test";
import { isXmasSeason } from "../src/lib/xmas-season";

describe("X-Mas season", () => {
  test("covers December and the first six days of January", () => {
    expect(isXmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isXmasSeason(new Date(2026, 11, 13, 12))).toBe(true);
    expect(isXmasSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
    expect(isXmasSeason(new Date(2027, 0, 1))).toBe(true);
  });

  test("includes the whole of 6 January in local time", () => {
    expect(isXmasSeason(new Date(2027, 0, 6, 0, 0))).toBe(true);
    expect(isXmasSeason(new Date(2027, 0, 6, 23, 59, 59))).toBe(true);
  });

  test("ends on 7 January and stays off until December", () => {
    expect(isXmasSeason(new Date(2027, 0, 7, 0, 0))).toBe(false);
    expect(isXmasSeason(new Date(2027, 5, 15))).toBe(false);
    expect(isXmasSeason(new Date(2027, 10, 30, 23, 59))).toBe(false);
    expect(isXmasSeason(new Date(2027, 11, 1))).toBe(true);
  });
});
