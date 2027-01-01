import type { YoutubeAccess } from "./server-status";

export type SabrPlaybackPoint = { positionMs: number | null; play: boolean };

type Options = {
  youtube: () => YoutubeAccess;
  fail: (error: unknown, positionMs?: number) => void;
  restart: () => void;
};

const PERMANENT_STATUSES = new Set([400, 401, 403, 422]);

function isPermanent(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("status" in error)) return false;
  return typeof error.status === "number" && PERMANENT_STATUSES.has(error.status);
}

// While the server changes connection, an engine that gives up is left as it is, then started again at the same
// place as soon as YouTube answers. A player that still has buffer is never touched.
export class SabrYoutubeRepair {
  private held: { error: unknown; positionMs?: number } | null = null;
  private resume: SabrPlaybackPoint | null = null;
  private point: () => SabrPlaybackPoint = () => ({ positionMs: null, play: false });

  private readonly options: Options;

  constructor(options: Options) {
    this.options = options;
  }

  /** Starts following a new engine, and tells where it resumes when a repair caused it. */
  begin(): SabrPlaybackPoint | null {
    const resume = this.resume;
    this.resume = null;
    this.held = null;
    return resume;
  }

  follow(point: () => SabrPlaybackPoint): void {
    this.point = point;
  }

  failed(error: unknown, positionMs?: number): void {
    if (this.options.youtube() === "recovering" && !isPermanent(error)) {
      this.held ??= { error, positionMs };
      return;
    }
    this.options.fail(error, positionMs);
  }

  answered(starved: boolean): void {
    const youtube = this.options.youtube();
    if (youtube === "recovering" || (!this.held && !starved)) return;
    const held = this.held;
    const point = this.point();
    const positionMs = held?.positionMs ?? point.positionMs;
    this.held = null;
    if (youtube === "blocked") {
      this.options.fail(
        held?.error ?? new Error("provider_access_blocked"),
        positionMs ?? undefined,
      );
      return;
    }
    this.resume = { positionMs, play: point.play };
    this.options.restart();
  }
}
