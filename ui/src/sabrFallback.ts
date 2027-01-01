/**
 * What the player does once SABR has let go of the element: which source comes
 * next, and the viewer's transport wishes while nothing is playing yet.
 */
import type { SabrResume } from "./sabrDeferred";
import type { SabrSession } from "./sabrSession";

/** The direct HLS stream first; the progressive one if that cannot play either. */
export type FallbackStage = "hls" | "progressive" | null;

export function fallbackSource(
  stage: FallbackStage,
  ordinary: { src: string; hls: boolean; hlsSrc: string },
): { src: string; hls: boolean } {
  if (stage === "hls") return { src: ordinary.hlsSrc, hls: true };
  return { src: ordinary.src, hls: stage === "progressive" ? false : ordinary.hls };
}

export function isAutoplayRefusal(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === "NotAllowedError";
}

/**
 * Resume playback, muted if the browser refuses sound. A play() interrupted by
 * a pause rejects too, and must stay paused.
 */
export function playOrMute(video: { play: () => Promise<void> }, forceMute: () => void): Promise<void> {
  return video.play().catch((error: unknown) => {
    if (!isAutoplayRefusal(error)) return;
    forceMute();
    return video.play().catch(() => {});
  });
}

type Media = Pick<HTMLVideoElement, "currentTime" | "paused" | "ended" | "play" | "pause">;

/** One path for play, pause and seek, whether SABR or the element's own source owns playback. */
export function createSabrTransport(refs: {
  session: { current: SabrSession | null };
  /** Where the next source has to continue, until it has. */
  resume: { current: SabrResume | null };
  media: { current: Media | null };
}) {
  const { session, resume, media } = refs;
  return {
    seekMedia(seconds: number): void {
      if (session.current) return session.current.seek(seconds);
      if (resume.current) resume.current.position = seconds;
      if (media.current) media.current.currentTime = seconds;
    },
    // Until the next source has loaded, the element reads 0: keep saying where playback is.
    mediaTime: () => session.current?.time() ?? resume.current?.position ?? media.current?.currentTime ?? 0,
    play(): Promise<void> {
      if (session.current) {
        session.current.play();
        return Promise.resolve();
      }
      if (resume.current) resume.current.playing = true;
      return media.current?.play() ?? Promise.resolve();
    },
    pause(): void {
      if (session.current) return session.current.pause();
      if (resume.current) resume.current.playing = false;
      media.current?.pause();
    },
    isPaused(): boolean {
      if (session.current) return session.current.paused;
      if (resume.current) return !resume.current.playing;
      return !media.current || media.current.paused || media.current.ended;
    },
    peekResume: () => resume.current,
    /** Once, when the next source has taken over. */
    takeResume(): SabrResume | null {
      const wanted = resume.current;
      resume.current = null;
      return wanted;
    },
  };
}
