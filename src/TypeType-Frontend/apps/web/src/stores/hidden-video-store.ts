import { create } from "zustand";
import type { HiddenVideoPlace } from "../types/user";

export type HiddenVideo = {
  url: string;
  place: HiddenVideoPlace;
  restore: () => void;
};

type State = {
  last: HiddenVideo | null;
  failed: boolean;
  show: (video: HiddenVideo) => void;
  fail: () => void;
  clear: () => void;
};

export const useHiddenVideoStore = create<State>((set) => ({
  last: null,
  failed: false,
  show: (last) => set({ last, failed: false }),
  fail: () => set({ last: null, failed: true }),
  clear: () => set({ last: null, failed: false }),
}));
