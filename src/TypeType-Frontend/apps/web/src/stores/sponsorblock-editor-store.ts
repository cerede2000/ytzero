import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SponsorBlockDraft } from "../lib/sponsorblock-direct";
import type { SponsorBlockSegmentItem } from "../types/api";

type State = {
  openFor: string | null;
  draft: { videoUrl: string; segment: SponsorBlockDraft } | null;
  sent: Record<string, SponsorBlockSegmentItem[]>;
  toggle: (videoUrl: string) => void;
  setDraft: (videoUrl: string, segment: SponsorBlockDraft | null) => void;
  addSent: (videoUrl: string, segment: SponsorBlockSegmentItem) => void;
};

/** What the SponsorBlock panel under the video shares with the timeline above it. */
export const useSponsorBlockEditorStore = create<State>((set) => ({
  openFor: null,
  draft: null,
  sent: {},
  toggle: (videoUrl) =>
    set((state) => ({ openFor: state.openFor === videoUrl ? null : videoUrl, draft: null })),
  setDraft: (videoUrl, segment) => set({ draft: segment && { videoUrl, segment } }),
  addSent: (videoUrl, segment) =>
    set((state) => ({
      sent: { ...state.sent, [videoUrl]: [...(state.sent[videoUrl] ?? []), segment] },
    })),
}));

type Notice = { accepted: boolean; accept: () => void };

export const useSponsorBlockNoticeStore = create<Notice>()(
  persist((set) => ({ accepted: false, accept: () => set({ accepted: true }) }), {
    name: "typetype-sponsorblock-notice",
  }),
);
