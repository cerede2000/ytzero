export const REGULAR_DISPLAY_MS = 6000;
const STATIC_DISPLAY_MS = 3000;
export const N_LANES = 8;
export const LANE_HEIGHT_PX = 36;

const MAX_PER_SECOND = 30;

type TimedComment = { durationMs: number; position: string };

const isRegular = (comment: TimedComment) => comment.position === "REGULAR";
const secondOf = (comment: TimedComment) => Math.floor(comment.durationMs / 1000);

// Some seconds of the busiest videos carry over 300 comments: they hid the picture and froze the page. Those seconds
// keep an even share of theirs; nearly every video stays below the limit.
export function thinBusySeconds<T extends TimedComment>(comments: readonly T[]): T[] {
  const perSecond = new Map<number, { total: number; seen: number }>();
  for (const comment of comments.filter(isRegular)) {
    const count = perSecond.get(secondOf(comment));
    if (count) count.total += 1;
    else perSecond.set(secondOf(comment), { total: 1, seen: 0 });
  }
  return comments.filter((comment) => {
    const count = isRegular(comment) ? perSecond.get(secondOf(comment)) : undefined;
    if (!count || count.total <= MAX_PER_SECOND) return true;
    const share = (index: number) => Math.floor((index * MAX_PER_SECOND) / count.total);
    count.seen += 1;
    return share(count.seen) > share(count.seen - 1);
  });
}

export function argbToColor(argb: number): string {
  const rgb = (argb >>> 0) & 0x00ffffff;
  return `#${rgb.toString(16).padStart(6, "0")}`;
}

export function displayDuration(position: string): number {
  return position === "REGULAR" ? REGULAR_DISPLAY_MS : STATIC_DISPLAY_MS;
}

export type DanmakuPlaybackSyncState = {
  pausedProp?: boolean;
  videoPaused?: boolean;
  mediaPaused?: boolean;
  videoWaiting?: boolean;
  mediaWaiting?: boolean;
  mediaSeeking?: boolean;
  videoSeeking?: boolean;
  isStalled?: boolean;
};

export function isDanmakuPlaybackPaused(state: DanmakuPlaybackSyncState): boolean {
  return Boolean(
    state.pausedProp ||
      state.videoPaused ||
      state.mediaPaused ||
      state.videoWaiting ||
      state.mediaWaiting ||
      state.mediaSeeking ||
      state.videoSeeking ||
      state.isStalled,
  );
}
