import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { deferSabrSession, type SabrResume } from "../sabrDeferred";
import { createSabrTransport, type FallbackStage } from "../sabrFallback";
import type { SabrSession, SabrView } from "../sabrSession";
import { PREFER_AV1_KEY } from "./useDirectStreamChoice";
import type { PlayerSettingsMenuProps } from "./PlayerSettingsMenu";

export interface SabrRequest {
  /** The profile's `player_quality`. */
  maxQuality?: string;
}

/**
 * Plays LocalPlayer's video through SABR while that works, and hands the element
 * back to its ordinary source when it does not. The transport functions act on
 * whichever of the two currently owns the element, so the player has one path.
 */
export function useSabrSource({
  request, videoId, mediaRef, startSeconds, autoplay, forceMute, onBusy, onFallback, audioOnly = false,
}: {
  /** Asked for when the player mounts; taking it away hands over to the ordinary source. */
  request: SabrRequest | undefined;
  videoId: string | undefined;
  mediaRef: RefObject<HTMLVideoElement | null>;
  startSeconds: number;
  autoplay: boolean;
  forceMute: (video: HTMLVideoElement) => void;
  onBusy: (busy: boolean) => void;
  onFallback: () => void;
  audioOnly?: boolean;
}) {
  const [wanted] = useState(() => Boolean(request));
  const [modeSwitching, setModeSwitching] = useState(false);
  // Once SABR has failed for a video it is not tried again while this player lives.
  const [failed, setFailed] = useState<{ videoId: string; resume: SabrResume; progressive?: boolean } | null>(null);
  // Bumped to start over when a page comes back from the back/forward cache.
  const [restart, setRestart] = useState(0);
  const [view, setView] = useState<SabrView | null>(null);
  const active = wanted && Boolean(videoId) && failed?.videoId !== videoId;

  const sessionRef = useRef<SabrSession | null>(null);
  // Where the ordinary source has to continue, until it has.
  const resumeRef = useRef<SabrResume | null>(null);
  const suspendedRef = useRef<SabrResume | null>(null);
  const latest = useRef({ request, startSeconds, autoplay, forceMute, onBusy, onFallback });
  latest.current = { request, startSeconds, autoplay, forceMute, onBusy, onFallback };

  useEffect(() => {
    const video = mediaRef.current;
    if (!active || !videoId || !video) return;
    const start = suspendedRef.current ?? { position: latest.current.startSeconds, playing: latest.current.autoplay };
    suspendedRef.current = null;
    resumeRef.current = null;
    setView(null);
    const onFallback = (resume: SabrResume) => {
      sessionRef.current = null;
      resumeRef.current = { ...resume };
      setFailed({ videoId, resume });
      latest.current.onFallback();
    };
    sessionRef.current = deferSabrSession(
      () => import("../sabrRuntime").then(({ startSabrSession }) => (from, deadlineAt) => startSabrSession(video, {
        videoId,
        maxQuality: latest.current.request?.maxQuality,
        preferAv1: localStorage.getItem(PREFER_AV1_KEY) === "1",
        forceMute: () => latest.current.forceMute(video),
        onView: setView,
        onBusy: (busy) => latest.current.onBusy(busy),
        onFallback,
      }, from, deadlineAt)),
      start,
      onFallback,
      (session) => { sessionRef.current = session; },
    );
    const onPageHide = () => {
      if (!sessionRef.current) return;
      suspendedRef.current = sessionRef.current.close();
      sessionRef.current = null;
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && suspendedRef.current) setRestart((count) => count + 1);
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, [active, mediaRef, restart, videoId]);

  const requested = Boolean(request);
  useEffect(() => { if (!requested) sessionRef.current?.fail(); }, [requested]);

  const appliedAudioOnly = useRef(false);
  const modeRevision = useRef(0);
  useEffect(() => {
    const session = sessionRef.current;
    if (!session || !active) { appliedAudioOnly.current = audioOnly; return; }
    if (appliedAudioOnly.current === audioOnly) return;
    const rev = ++modeRevision.current;
    setModeSwitching(true);
    session.setAudioOnly(audioOnly)
      .then(() => { if (rev === modeRevision.current) appliedAudioOnly.current = audioOnly; })
      .catch(() => {})
      .finally(() => { if (rev === modeRevision.current) setModeSwitching(false); });
  }, [audioOnly, active]);

  // Stable for the life of the player, so the player's listeners may close over it.
  const [transport] = useState(() => createSabrTransport({ session: sessionRef, resume: resumeRef, media: mediaRef }));
  const stage: FallbackStage = !active && failed?.videoId === videoId && failed ? (failed.progressive ? "progressive" : "hls") : null;

  const setPreferAv1 = useCallback((on: boolean) => {
    localStorage.setItem(PREFER_AV1_KEY, on ? "1" : "0");
    sessionRef.current?.setPreferAv1(on);
  }, []);

  /** The gear menu's Quality and Audio track while SABR owns the element. */
  const menu: Pick<PlayerSettingsMenuProps, "quality" | "audio"> | null = !active ? null : {
    quality: {
      loading: !view,
      rows: view?.rows ?? [],
      active: view?.active ?? null,
      auto: view?.auto ?? true,
      autoQuality: view?.autoQuality ?? null,
      preferAv1: view?.preferAv1 ?? false,
      canChooseCodec: view?.canChooseCodec ?? false,
      onSelect: (quality) => sessionRef.current?.selectQuality(quality),
      onPreferAv1: setPreferAv1,
    },
    audio: view && view.audioTracks.length ? {
      tracks: view.audioTracks,
      selected: view.selectedAudio,
      onSelect: (track) => sessionRef.current?.selectAudio(track.id),
    } : undefined,
  };

  return {
    transport,
    active,
    stage,
    modeSwitching,
    /** How the current fallback source was handed the element. */
    handoff: stage ? failed?.resume : undefined,
    /** The direct HLS stream failed as well: the progressive one takes over where it was. */
    hlsFailed(at: SabrResume) {
      if (!videoId) return;
      const resume = resumeRef.current ?? at;
      resumeRef.current = { ...resume };
      setFailed({ videoId, resume, progressive: true });
      latest.current.onFallback();
    },
    menu,
  };
}
