// hls.js names the tracks of the captions carried inside the video this way.
const EMBEDDED_TRACK = /^textTrack[1-4]$/;

// The broadcaster's encoder writes captions in the top left corner. The rows of one caption are separate cues, given
// from top to bottom: counting their lines from the bottom keeps them in order.
export function placeEmbeddedCues(cues: VTTCue[]): void {
  for (const [row, cue] of cues.entries()) {
    cue.line = row - cues.length;
    cue.position = "auto";
    cue.size = 100;
    cue.align = "center";
  }
}

function dropCues(track: TextTrack, start: number, end: number): void {
  const { mode } = track;
  if (mode === "disabled") track.mode = "hidden";
  for (const cue of Array.from(track.cues ?? [])) {
    if (cue.startTime >= start && cue.endTime <= end) track.removeCue(cue);
  }
  if (mode === "disabled") track.mode = mode;
}

// The captions of played video leave with it, as hls.js does for the tracks it draws itself. Firefox walks every cue
// each time Video.js adds one to a track that is off: a long broadcast ended up freezing the tab.
export function dropPlayedCaptions(video: HTMLVideoElement, start: number, end: number): void {
  if (video.currentTime < end) return;
  for (const element of video.querySelectorAll("track")) {
    if (EMBEDDED_TRACK.test(element.id)) dropCues(element.track, start, end);
  }
}
