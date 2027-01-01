import { beforeEach, describe, expect, test } from "bun:test";
import {
  connectionSpeed,
  recordSpeed,
  resetConnectionSpeed,
  sampleSpeed,
} from "../src/lib/connection-speed";

describe("connection speed", () => {
  beforeEach(() => {
    localStorage.clear();
    resetConnectionSpeed();
  });

  test("a large media response is a sample, small or foreign ones are not", () => {
    const media = {
      name: "https://i/api/sabr/x",
      transferSize: 4_000_000,
      responseStart: 0,
      responseEnd: 500,
    };
    expect(sampleSpeed(media)).toBe(8_000_000);
    expect(sampleSpeed({ ...media, transferSize: 10_000 })).toBeNull();
    expect(sampleSpeed({ ...media, transferSize: 0, responseEnd: 0 })).toBeNull();
    expect(sampleSpeed({ ...media, name: "https://i/assets/index.js" })).toBeNull();
  });

  test("a server too fast to time proves at least a high speed", () => {
    const local = {
      name: "https://i/api/sabr/x",
      transferSize: 330_000,
      responseStart: 2,
      responseEnd: 3,
    };
    expect(sampleSpeed(local)).toBe(16_500_000);
  });

  test("the speed Chrome makes up for a local server is not believed", () => {
    const connection = { downlink: 1.5, rtt: 0 };
    Object.defineProperty(navigator, "connection", { value: connection, configurable: true });
    try {
      expect(connectionSpeed()).toBe(1_250_000);
      connection.rtt = 150;
      expect(connectionSpeed()).toBe(187_500);
    } finally {
      Reflect.deleteProperty(navigator, "connection");
    }
  });

  test("samples are averaged and the estimate survives a reload", () => {
    recordSpeed(10_000_000, 1000);
    recordSpeed(20_000_000, 2000);
    expect(connectionSpeed(3000)).toBe(13_000_000);
    resetConnectionSpeed();
    expect(connectionSpeed(3000)).toBe(13_000_000);
  });

  test("an estimate older than a week is forgotten", () => {
    recordSpeed(10_000_000, 0);
    resetConnectionSpeed();
    expect(connectionSpeed(8 * 24 * 60 * 60 * 1000)).toBeNull();
  });
});
