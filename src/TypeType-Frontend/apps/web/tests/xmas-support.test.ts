import { describe, expect, test } from "bun:test";
import { artScale, artSize } from "../src/xmas/art-scale";
import { gameLocale, gameSource } from "../src/xmas/game-locale";
import { blockFilled, buildMosaic, seededRandom } from "../src/xmas/mosaic";
import { createSnowfall, stepSnowfall } from "../src/xmas/snow";
import { isSoftwareRenderer } from "../src/xmas/webgl-check";

describe("xmas support", () => {
  test("maps interface locales to the game languages", () => {
    expect(gameLocale("fr")).toBe("fr");
    expect(gameLocale("de")).toBe("de");
    expect(gameLocale("zh-Hans-CN")).toBe("zh");
    expect(gameLocale("en")).toBe("en");
    expect(gameLocale("ja")).toBe("en");
    expect(gameLocale("ru")).toBe("en");
    expect(gameLocale("")).toBe("en");
  });

  test("adds the language to the game address", () => {
    expect(gameSource("/xmas/play/index.html", "fr")).toBe("/xmas/play/index.html?lang=fr");
    expect(gameSource("http://host:1/x?a=1", "zh-Hans-CN")).toBe("http://host:1/x?a=1&lang=zh");
  });

  test("picks the art scale from the viewport height", () => {
    expect(artScale(720)).toBe(2);
    expect(artScale(899)).toBe(2);
    expect(artScale(1080)).toBe(3);
    expect(artScale(1440)).toBe(4);
    expect(artSize(1920, 1080)).toEqual({ scale: 3, width: 640, height: 360 });
    expect(artSize(1921, 1081).width).toBe(641);
  });

  test("the closing mosaic uses irregular blocks and ends fully covered", () => {
    const blocks = buildMosaic(640, 360, 3, seededRandom(7));
    const sizes = new Set(blocks.flatMap((b) => [b.w, b.h]));
    expect(sizes.size).toBeGreaterThan(2);
    for (const size of sizes) {
      expect(size * 3).toBeGreaterThanOrEqual(15);
      expect(size * 3).toBeLessThanOrEqual(33);
    }
    const covered = new Uint8Array(640 * 360);
    for (const b of blocks) {
      expect(blockFilled(b, 1)).toBe(true);
      for (let y = b.y; y < Math.min(b.y + b.h, 360); y++) {
        for (let x = b.x; x < Math.min(b.x + b.w, 640); x++) covered[y * 640 + x] = 1;
      }
    }
    expect(covered.every((value) => value === 1)).toBe(true);
    expect(blocks.filter((b) => blockFilled(b, 0.4)).length).toBeLessThan(blocks.length);
  });

  test("snow gathers a little on the ledge and no more than a few pixels", () => {
    const random = seededRandom(3);
    const snow = createSnowfall(200, 120, 20, random);
    for (let i = 0; i < 60 * 120; i++) stepSnowfall(snow, 1 / 60, i / 60, random);
    const total = snow.pile.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(5);
    expect(Math.max(...snow.pile)).toBeLessThanOrEqual(3);
  });

  test("tells a software renderer from a graphics card", () => {
    expect(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")).toBe(true);
    expect(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)")).toBe(false);
    expect(isSoftwareRenderer("")).toBe(false);
  });
});
