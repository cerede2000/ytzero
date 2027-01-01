import { create } from "zustand";
import { persist } from "zustand/middleware";
import { markNoticeSeen } from "../lib/release-notice";

type ReleaseNoticeStore = {
  open: boolean;
  starred: boolean;
  show: () => void;
  close: () => void;
  setStarred: (starred: boolean) => void;
};

/** The window of the last release, and whether its star stays in the top bar. */
export const useReleaseNoticeStore = create<ReleaseNoticeStore>()(
  persist(
    (set) => ({
      open: false,
      starred: true,
      show: () => set({ open: true }),
      close: () => {
        markNoticeSeen();
        set({ open: false });
      },
      setStarred: (starred) => set({ starred }),
    }),
    {
      name: "typetype-release-star",
      partialize: ({ starred }) => ({ starred }),
    },
  ),
);
