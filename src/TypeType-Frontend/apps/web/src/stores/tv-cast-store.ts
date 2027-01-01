import { create } from "zustand";
import { ApiError } from "../lib/api";
import { commandTv, playOnTv, type RemoteTv, type TvCommand } from "../lib/api-remote";
import { castCommanded, endedCast, openCast, type TvCast } from "../lib/tv-cast";

type State = {
  /** A person is choosing the TV that plays the video of the page. */
  choosing: boolean;
  cast: TvCast | null;
  /** The last video sent to a TV and not taken back: its progress is the one the TV saves. */
  elsewhere: string | null;
  setChoosing: (choosing: boolean) => void;
  setCast: (cast: TvCast | null) => void;
  takeBack: () => void;
  start: (videoUrl: string, tv: RemoteTv, positionMs: number | undefined) => Promise<void>;
  command: (command: TvCommand) => Promise<void>;
};

/** The video of this page that plays on a TV instead of here. */
export const useTvCastStore = create<State>((set, get) => ({
  choosing: false,
  cast: null,
  elsewhere: null,
  setChoosing: (choosing) => set({ choosing }),
  setCast: (cast) => set({ cast }),
  takeBack: () => set({ cast: null, elsewhere: null }),
  start: async (videoUrl, tv, positionMs) => {
    const { cast: previous, command } = get();
    if (previous && previous.tv.deviceId !== tv.deviceId) void command({ kind: "pause" });
    const opening = openCast(videoUrl, tv, positionMs, Date.now());
    set({ cast: opening, elsewhere: videoUrl });
    try {
      await playOnTv(tv.deviceId, videoUrl, positionMs);
    } catch (error) {
      const cast = get().cast;
      if (cast?.startedAt !== opening.startedAt) return;
      const left = error instanceof ApiError && error.status === 404;
      set({ cast: endedCast(cast, left ? "gone" : "unreachable", Date.now()) });
    }
  },
  command: async (command) => {
    const { cast } = get();
    if (!cast || cast.ended) return;
    set({ cast: castCommanded(cast, command, Date.now()) });
    try {
      await commandTv(cast.tv.deviceId, command);
    } catch {
      // The TV keeps reporting its state, which puts the screen right again.
    }
  },
}));
