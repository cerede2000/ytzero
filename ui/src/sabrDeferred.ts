import type { SabrSession } from "./sabrSession";

/** From mount to the first playable data; past it the direct stream takes over. */
export const SABR_START_DEADLINE_MS = 10_000;

/** Where and how playback goes on after SABR lets go of the element. */
export interface SabrResume {
  position: number;
  playing: boolean;
}

/**
 * Stands in for the session while its code loads. It keeps what the viewer asks
 * for meanwhile, starts the real session from that, and gives up like one: the
 * start deadline covers the download too.
 */
export function deferSabrSession(
  load: () => Promise<(start: SabrResume, deadlineAt: number) => SabrSession>,
  start: SabrResume,
  onFallback: (resume: SabrResume) => void,
  onStarted: (session: SabrSession) => void,
): SabrSession {
  const wanted = { ...start };
  const deadlineAt = Date.now() + SABR_START_DEADLINE_MS;
  let done = false;
  const close = () => {
    done = true;
    clearTimeout(timer);
    return { ...wanted };
  };
  const fail = () => {
    if (!done) onFallback(close());
  };
  const timer = setTimeout(fail, SABR_START_DEADLINE_MS);
  void load().then((create) => {
    if (done) return;
    clearTimeout(timer);
    done = true;
    onStarted(create({ ...wanted }, deadlineAt));
  }).catch(fail);
  return {
    close,
    fail,
    play: () => { wanted.playing = true; },
    pause: () => { wanted.playing = false; },
    seek: (seconds) => { wanted.position = Math.max(0, seconds); },
    time: () => wanted.position,
    get paused() { return !wanted.playing; },
    selectQuality: () => {},
    selectAudio: () => {},
    setPreferAv1: () => {},
    setAudioOnly: () => Promise.resolve(),
  };
}
