import { describe, expect, test } from "bun:test";
import {
  buildChoices,
  pickAuto,
  qualityLabel,
  secondsAt,
} from "../src/components/download-choices";
import type { DownloadOption } from "../src/components/download-options";

function video(
  id: string,
  width: number,
  height: number,
  codec: string,
  bytes: number | null,
  format = "mp4",
): DownloadOption {
  return {
    id,
    mode: "video",
    label: "",
    detail: "",
    size: "",
    recommended: false,
    videoItag: id,
    width,
    height,
    fps: 24,
    videoCodec: codec,
    format,
    qualityHint: "best",
    bytes,
    estimated: false,
  };
}

function audio(id: string, bitrate: number, bytes: number, format = "mp4"): DownloadOption {
  return {
    id,
    mode: "audio",
    label: "",
    detail: "",
    size: "",
    recommended: false,
    audioItag: id,
    bitrate,
    audioCodec: format === "webm" ? "opus" : "mp4a.40.2",
    format,
    qualityHint: "best",
    bytes,
    estimated: false,
  };
}

const options = [
  video("271", 2560, 1072, "vp9", 127_000_000, "webm"),
  video("137", 1920, 804, "avc1.640028", 76_000_000),
  video("248", 1920, 804, "vp9", 54_000_000, "webm"),
  video("136", 1280, 536, "avc1.4d401f", 20_000_000),
  audio("140", 130, 7_500_000),
  audio("251", 140, 7_800_000, "webm"),
];

describe("download choices", () => {
  test("sizes keep their usual name whatever the shape", () => {
    expect(qualityLabel(1920, 804)).toBe("1080p");
    expect(qualityLabel(2048, 858)).toBe("1080p");
    expect(qualityLabel(1080, 1920)).toBe("1080p");
    expect(qualityLabel(3840, 1608)).toBe("2160p");
    expect(qualityLabel(0, 720)).toBe("720p");
    expect(qualityLabel(854, 480)).toBe("480p");
  });

  test("one row per size, H.264 first, with the audio in the size", () => {
    const rows = buildChoices(options, "video");
    expect(rows.map((row) => row.title)).toEqual(["1440p", "1080p", "720p"]);
    expect(rows[1].option.videoItag).toBe("137");
    expect(rows[1].bytes).toBe(83_500_000);
    expect(rows[0].bytes).toBe(127_000_000 + 7_800_000);
  });

  test("Auto fits the measured speed and falls back to 1080p", () => {
    const rows = buildChoices(options, "video");
    expect(pickAuto(rows, 10_000_000)?.title).toBe("1440p");
    expect(pickAuto(rows, 1_000_000)?.title).toBe("720p");
    expect(pickAuto(rows, 100_000)?.title).toBe("720p");
    expect(pickAuto(rows, null)?.title).toBe("1080p");
    expect(secondsAt(83_500_000, 10_000_000)).toBe(8);
  });
});
