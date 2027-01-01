import { useQueryClient } from "@tanstack/react-query";
import { setVideoHidden } from "../lib/api-collections";
import { hideFromCache } from "../lib/hidden-video-cache";
import { type HiddenVideo, useHiddenVideoStore } from "../stores/hidden-video-store";
import type { HiddenVideoPlace } from "../types/user";

export function useHideVideo() {
  const client = useQueryClient();
  const { show, fail, clear } = useHiddenVideoStore.getState();

  async function hide(place: HiddenVideoPlace, url: string) {
    const restore = hideFromCache(client, place, url);
    show({ url, place, restore });
    try {
      await setVideoHidden(url, place, true);
    } catch {
      restore();
      fail();
    }
  }

  async function undo(video: HiddenVideo) {
    clear();
    video.restore();
    await setVideoHidden(video.url, video.place, false).catch(fail);
  }

  return { hide, undo };
}
