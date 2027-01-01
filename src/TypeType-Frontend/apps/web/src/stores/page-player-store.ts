import { create } from "zustand";

type PagePlayer = {
  videoUrl: string;
  positionMs: () => number;
  seek: (seconds: number) => void;
  pause: () => void;
};

type State = {
  player: PagePlayer | null;
  setPlayer: (player: PagePlayer | null) => void;
};

/** The player of the watch page, for the controls that live under it. */
export const usePagePlayerStore = create<State>((set) => ({
  player: null,
  setPlayer: (player) => set({ player }),
}));
