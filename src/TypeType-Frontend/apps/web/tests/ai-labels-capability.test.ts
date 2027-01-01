import { describe, expect, test } from "bun:test";

if (!("localStorage" in globalThis)) {
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    },
  });
}

const { normalizeInstanceCapabilities } = await import("../src/lib/api-instance");
const { discoveryOptions } = await import("../src/settings/settings-content-toggles");

describe("AI labels", () => {
  test("stay off when the Server does not announce them", () => {
    expect(normalizeInstanceCapabilities({ guestAllowed: true })?.aiLabels).toEqual({
      enabled: false,
    });
    expect(
      normalizeInstanceCapabilities({ guestAllowed: true, aiLabels: { enabled: true } })?.aiLabels,
    ).toEqual({ enabled: true });
  });

  test("offer the hide setting only when the administrator keeps them", () => {
    const keys = (on: boolean) => discoveryOptions(on).map((option) => option.key);
    expect(keys(false)).not.toContain("hideAiLabeledVideos");
    expect(keys(true)).toContain("hideAiLabeledVideos");
  });
});
