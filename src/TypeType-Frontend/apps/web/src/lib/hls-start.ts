import Hls, {
  CapLevelController,
  type FragLoadingData,
  type Fragment,
  type ManifestParsedData,
} from "hls.js";
import { connectionSpeed } from "./connection-speed";
import { hlsStartLevel } from "./hls-start-level";

type Connection = { saveData?: boolean };

const CHECK_MS = 1200;
const SHORT_WAIT_MS = 800;

function savesData(): boolean {
  const { connection } = navigator as Navigator & { connection?: Connection };
  return connection?.saveData === true;
}

// How long the rest of a segment should take, from what came so far. Null before the first byte: the server is far
// or busy, and a smaller segment would not come sooner.
function remainingMs({ stats, duration }: Fragment, bitrate: number): number | null {
  if (stats.loading.first === 0 || stats.loaded === 0) return null;
  const left = Math.max(0, (bitrate * duration) / 8 - stats.loaded);
  return (left * (performance.now() - stats.loading.first)) / stats.loaded;
}

// Chooses the first quality from the speed this browser is known to have, and goes back to the lowest one when the
// first segment comes too slowly: the connection may have changed since the speed was measured.
function followStart(hls: Hls, shortSegments: boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(timer);
    hls.off(Hls.Events.FRAG_LOADING, watch);
  };
  const check = (frag: Fragment) => {
    const remaining = remainingMs(frag, hls.levels[frag.level]?.bitrate ?? 0);
    if (remaining === null) {
      timer = setTimeout(check, CHECK_MS, frag);
      return;
    }
    if (remaining <= SHORT_WAIT_MS) return;
    // As hls.js does for a slow segment while it plays. stopLoad would also cut the sound, which may then come back
    // undecrypted and break playback.
    hls.nextAutoLevel = 0;
    frag.abortRequests();
    hls.trigger(Hls.Events.FRAG_LOAD_EMERGENCY_ABORTED, { frag, part: null, stats: frag.stats });
  };
  const watch = (_event: string, { frag }: FragLoadingData) => {
    if (frag.type !== "main" || frag.sn === "initSegment") return;
    settle();
    if (frag.level > 0) timer = setTimeout(check, CHECK_MS, frag);
  };
  hls.on(Hls.Events.MANIFEST_PARSED, (_event, { levels }: ManifestParsedData) => {
    settle();
    if (savesData()) return;
    hls.startLevel = hlsStartLevel(levels, connectionSpeed(), shortSegments);
    hls.on(Hls.Events.FRAG_LOADING, watch);
  });
  hls.on(Hls.Events.FRAG_LOADED, (_event, { frag }) => {
    if (frag.type === "main" && frag.sn !== "initSegment") clearTimeout(timer);
  });
  hls.on(Hls.Events.DESTROYING, settle);
}

// The player asks for the first segment as soon as it reads the playlist, often before it is on the page. Only a
// controller given to hls.js listens early enough.
function startController(shortSegments: boolean) {
  return class extends CapLevelController {
    constructor(hls: Hls) {
      super(hls);
      followStart(hls, shortSegments);
    }
  };
}

export const HLS_REPLAY_START = { capLevelController: startController(false) };
export const HLS_LIVE_START = { capLevelController: startController(true) };
