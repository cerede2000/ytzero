import { useQuery } from "@tanstack/react-query";
import { fetchTvs } from "../lib/api-remote";
import { useAfterFirstFrame } from "./use-after-first-frame";
import { useAuth } from "./use-auth";

const CHOOSING_REFRESH_MS = 3_000;

/** Read when the page opens and when the tab comes back, on a timer only while a person chooses: most accounts have no TV. */
export function useTvs(videoUrl: string, choosing: boolean) {
  const { authReady, isAuthed, isGuest, me } = useAuth();
  const videoStarted = useAfterFirstFrame(videoUrl);
  const profileId = me?.id ?? null;
  return useQuery({
    queryKey: ["remote-tvs", profileId],
    queryFn: ({ signal }) => fetchTvs(signal),
    enabled: authReady && isAuthed && !isGuest && profileId !== null && videoStarted,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: choosing ? CHOOSING_REFRESH_MS : false,
  });
}
