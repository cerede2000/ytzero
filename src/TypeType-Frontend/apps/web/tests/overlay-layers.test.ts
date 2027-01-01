import { expect, test } from "bun:test";
import { overlayLayer } from "../src/lib/overlay-layers";

function depth(layer: string): number {
  return Number(layer.match(/^z-\[(\d+)\]$/)?.[1]);
}

test("a confirmation opens above every panel and sheet it is asked from", () => {
  const confirm = depth(overlayLayer.confirm);
  for (const [name, layer] of Object.entries(overlayLayer)) {
    if (name === "confirm") continue;
    expect(depth(layer)).toBeLessThan(confirm);
  }
});
