import type { RemoteTv, TvCommand } from "./api-remote";

/** How long a TV gets to open the app and show the video. */
export const TV_OPEN_LIMIT_MS = 20_000;

/** How long a TV may stay silent before it counts as gone: its Wi-Fi drops, or this computer slept. */
export const TV_LOST_LIMIT_MS = 10_000;

/** The TV plays something else or nothing, left, or never showed the video. */
export type TvCastEnd = "stopped" | "gone" | "unreachable";

export type TvCast = {
  videoUrl: string;
  tv: RemoteTv;
  startedAt: number;
  /** What the TV played before, to tell the video it was just sent from the one it is leaving. */
  before: string | null;
  /** What the TV plays for this page, once it does. */
  showing: string | null;
  positionMs: number;
  heardAt: number;
  ended: TvCastEnd | null;
};

export function openCast(
  videoUrl: string,
  tv: RemoteTv,
  positionMs: number | undefined,
  now: number,
): TvCast {
  return {
    videoUrl,
    tv,
    startedAt: now,
    before: tv.video?.url ?? null,
    showing: null,
    positionMs: positionMs ?? 0,
    heardAt: now,
    ended: null,
  };
}

export function castAfter(cast: TvCast, tv: RemoteTv, now: number): TvCast {
  const url = tv.video?.url ?? null;
  if (cast.showing === null) {
    const arrived = url !== null && (url === cast.videoUrl || url !== cast.before);
    if (!arrived) return { ...cast, tv };
  } else if (url === null && tv.screen === "player") {
    // Between two videos the TV shows its player before it names the next one.
    const tv = { ...cast.tv, playing: false };
    return { ...cast, tv, positionMs: castPosition(cast, now), heardAt: now };
  } else if (url !== cast.showing && url !== cast.videoUrl) {
    return endedCast(cast, "stopped", now);
  }
  return { ...cast, tv, showing: url, positionMs: tv.positionMs ?? 0, heardAt: now };
}

export function endedCast(cast: TvCast, ended: TvCastEnd, now: number): TvCast {
  return { ...cast, ended, positionMs: castPosition(cast, now), heardAt: now };
}

/** What the TV is about to report, shown without waiting for it. */
export function castCommanded(cast: TvCast, command: TvCommand, now: number): TvCast {
  const here = { ...cast, positionMs: castPosition(cast, now), heardAt: now };
  if (command.kind === "seek") return { ...here, positionMs: command.positionMs };
  if (command.kind === "skip") {
    return { ...here, positionMs: Math.max(0, here.positionMs + command.skipMs) };
  }
  return { ...here, tv: { ...cast.tv, playing: command.kind === "play" } };
}

/** Where the TV is now: it only reports its place every few seconds. */
export function castPosition(cast: TvCast, now: number): number {
  const running = cast.showing !== null && cast.ended === null && cast.tv.playing;
  const duration = cast.tv.durationMs ?? 0;
  const position = cast.positionMs + (running ? Math.max(0, now - cast.heardAt) : 0);
  return duration > 0 ? Math.min(position, duration) : position;
}
