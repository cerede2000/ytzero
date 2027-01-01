import { expect, test } from "bun:test";
import { dropPlayedCaptions, placeEmbeddedCues } from "../src/lib/embedded-captions";

type Cue = { startTime: number; endTime: number };

// A browser gives no cues for a track that is off.
function fakeTrack(id: string, mode: string, cues: Cue[]) {
  const list = [...cues];
  const modes: string[] = [];
  const track = {
    get mode() {
      return mode;
    },
    set mode(next: string) {
      mode = next;
      modes.push(next);
    },
    get cues() {
      return mode === "disabled" ? null : list;
    },
    removeCue: (cue: Cue) => list.splice(list.indexOf(cue), 1),
  };
  return { id, track, list, modes };
}

const fakeVideo = (currentTime: number, tracks: ReturnType<typeof fakeTrack>[]) =>
  ({ currentTime, querySelectorAll: () => tracks }) as unknown as HTMLVideoElement;

const cues = () => [
  { startTime: 1, endTime: 2 },
  { startTime: 9, endTime: 11 },
  { startTime: 30, endTime: 31 },
];

test("centres the rows of an embedded caption at the bottom, in order", () => {
  const rows = [1, 2, 3].map((line) => ({ line, position: 20, size: 80, align: "left" }));
  placeEmbeddedCues(rows as unknown as VTTCue[]);
  expect(rows.map((cue) => cue.line)).toEqual([-3, -2, -1]);
  expect(rows[0]).toEqual({ line: -3, position: "auto", size: 100, align: "center" } as never);
});

test("drops the captions of flushed video, also on a track that is off", () => {
  const shown = fakeTrack("textTrack1", "showing", cues());
  const off = fakeTrack("textTrack2", "disabled", cues());
  dropPlayedCaptions(fakeVideo(25, [shown, off]), 0, 10);
  expect(shown.list.map((cue) => cue.startTime)).toEqual([9, 30]);
  expect(off.list.map((cue) => cue.startTime)).toEqual([9, 30]);
  expect(shown.modes).toEqual([]);
  expect(off.track.mode).toBe("disabled");
});

test("leaves subtitle files and captions ahead of the viewer alone", () => {
  const file = fakeTrack("subtitles0", "showing", cues());
  const ahead = fakeTrack("textTrack1", "showing", cues());
  dropPlayedCaptions(fakeVideo(25, [file]), 0, 20);
  dropPlayedCaptions(fakeVideo(5, [ahead]), 0, 40);
  expect(file.list).toHaveLength(3);
  expect(ahead.list).toHaveLength(3);
});
