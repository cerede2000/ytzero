import { TypeTypeMsePlayer, type TypeTypeMseQuality } from "@typetype/mse";
import { useEffect, useRef, useState } from "react";
import { useLatestValue } from "../hooks/use-latest-value";
import { useSabrEngineHandlers } from "../hooks/use-sabr-engine-handlers";
import { useSabrErrorReporter } from "../hooks/use-sabr-error-reporter";
import { useSabrMediaSettings } from "../hooks/use-sabr-media-settings";
import { useSabrModeSwitch } from "../hooks/use-sabr-mode-switch";
import { useSabrQualitySwitch } from "../hooks/use-sabr-quality-switch";
import { useSabrYoutubeRepair } from "../hooks/use-sabr-youtube-repair";
import { extractBearerToken, resolveUnauthorizedRetryToken } from "../lib/authed";
import { recordClientEvent } from "../lib/client-debug-log";
import { toAbsoluteApiUrl } from "../lib/env";
import { addPlaybackTraceHeader, currentPlaybackTraceContext } from "../lib/playback-trace";
import {
  confirmAutoplayOnPlaying,
  guardAutoplay,
  SabrAutoplayAttempt,
  SabrAutoplayDeadline,
} from "../lib/sabr-autoplay";
import { observeSabrMsePlayback } from "../lib/sabr-mse-playback-trace";
import * as sabrNativePause from "../lib/sabr-native-pause";
import { SabrPlaybackRatePreference } from "../lib/sabr-playback-rate-preference";
import { isAbortError } from "../lib/sabr-playback-retry";
import { cancelPendingSabrSeek, positionMs, runSabrSeek } from "../lib/sabr-player-seek";
import { sabrResumePositionMs } from "../lib/sabr-starvation";
import { SabrVideoHandoff } from "../lib/sabr-video-handoff";
import {
  captureSabrVideoHandoffCleanupPosition as captureCleanupPosition,
  registerSabrVideoHandoffPositionCapture as registerPosition,
} from "../lib/sabr-video-handoff-events";
import { followSabrEngineSeeks, registerSabrVidstackControls } from "../lib/sabr-vidstack-bridge";
import { reportStartup } from "../lib/startup-report";
import { useAuthStore } from "../stores/auth-store";
import type { SabrMsePlayerProps } from "./sabr-mse-player-types";
export function SabrMsePlayer({
  config,
  retryKey,
  playbackRatePreference,
  video,
  startTime,
  autoplay,
  initialVolume,
  initialMuted,
  settingsReady,
  onVolumeChange,
  onError,
  onSeekStateChange,
  onModeSwitchChange,
  onSeekReady,
  onPositionReaderChange,
}: SabrMsePlayerProps) {
  const engineRef = useRef<TypeTypeMsePlayer | null>(null);
  const qualityRef = useRef<TypeTypeMseQuality | null>(null);
  const pendingPlayRef = useRef(false);
  const seekingRef = useRef(false);
  const seekRef = useRef({ targetMs: 0, play: false });
  const errorReportedRef = useRef(false);
  const videoHandoffRef = useRef(new SabrVideoHandoff());
  const fallbackPlaybackRateRef = useRef(new SabrPlaybackRatePreference());
  const playbackRate = playbackRatePreference ?? fallbackPlaybackRateRef.current;
  const [engineReady, setEngineReady] = useState(false);
  const latestConfig = useLatestValue(config);
  const latestStartTime = useLatestValue(startTime);
  const settingsReadyRef = useRef(settingsReady);
  settingsReadyRef.current = settingsReady;
  const latestHandlers = useLatestValue({
    autoplay,
    onSeekStateChange,
    onModeSwitchChange,
    onSeekReady,
    onPositionReaderChange,
    onVolumeChange,
  });
  const { repair, restarts, reportError } = useSabrYoutubeRepair(
    video,
    useSabrErrorReporter(errorReportedRef, onError, video, config),
  );
  const { latestEngineHandlers, setQualityTransitioning } = useSabrEngineHandlers(
    latestHandlers,
    reportError,
  );
  useSabrQualitySwitch(
    config,
    engineReady,
    engineRef,
    qualityRef,
    seekingRef,
    setQualityTransitioning,
  );
  useSabrModeSwitch(config.audioOnly === true, engineRef, seekingRef, latestEngineHandlers);
  useSabrMediaSettings(video, settingsReady, initialVolume, initialMuted);
  useEffect(() => {
    if (!video) return;
    if (retryKey + restarts > 0) {
      recordClientEvent("player.sabr_engine_retry", { attempt: retryKey + restarts });
    }
    errorReportedRef.current = false;
    const resume = repair.begin();
    const wantsAutoplay = () => (resume ? resume.play : latestHandlers().autoplay);
    const { startTimeMs: initialStartTimeMs, replacingVideo } = videoHandoffRef.current.attach(
      video,
      config.videoId,
      resume?.positionMs ?? latestStartTime(),
    );
    const autoplayAttempt = new SabrAutoplayAttempt();
    const initialConfig = latestConfig();
    const engine = new TypeTypeMsePlayer(video, {
      endpoint: toAbsoluteApiUrl(""),
      videoId: config.videoId,
      videoItag: initialConfig.videoItag,
      audioItag: initialConfig.audioItag,
      audioTrackId: initialConfig.audioTrackId,
      audioOnly: initialConfig.audioOnly,
      isLive: initialConfig.isLive,
      startTimeMs: initialStartTimeMs,
      getHeaders: () => {
        const headers = new Headers();
        const currentToken = useAuthStore.getState().token;
        if (currentToken) headers.set("authorization", `Bearer ${currentToken}`);
        return addPlaybackTraceHeader(headers);
      },
      onUnauthorized: async (_status, requestHeaders) => {
        const failedToken = extractBearerToken(requestHeaders.get("authorization"));
        return Boolean(
          await resolveUnauthorizedRetryToken(
            failedToken,
            "SABR",
            `/sabr/playback/${config.videoId}`,
          ),
        );
      },
    });
    const stopPlaybackTrace = observeSabrMsePlayback(video, config.videoId, engine, reportError);
    const stopStartupReport = reportStartup(
      video,
      config.videoId,
      currentPlaybackTraceContext()?.traceId,
    );
    engineRef.current = engine;
    qualityRef.current = initialConfig;
    let engineLoaded = false;
    const { unregister: unregisterMediaElementObservers, settle: settlePlaybackRate } =
      sabrNativePause.registerSabrPlaybackRateObservers(
        video,
        settingsReadyRef,
        engine,
        latestHandlers,
        playbackRate,
      );
    const offPosition = registerPosition(video, videoHandoffRef.current, config.videoId);
    const offSeekTargets = followSabrEngineSeeks(video, engine);
    const playEngine = () => engine.play().then(settlePlaybackRate);
    const seekEngine = (seconds: number) => {
      const targetMs = Math.max(0, Math.round(seconds * 1000));
      seekRef.current = {
        targetMs,
        play: seekingRef.current ? seekRef.current.play : !video.paused,
      };
      runSabrSeek(
        engine,
        targetMs,
        seekingRef,
        (error) => reportError(error, targetMs),
        latestHandlers().onSeekStateChange,
      );
    };
    playbackRate.initialize(video);
    const unregisterNativePause = sabrNativePause.registerSabrNativePause(
      video,
      engine,
      seekingRef,
      sabrNativePause.createSabrNativePauseHandler(video, pendingPlayRef, autoplayAttempt),
    );
    const autoplayDeadline = new SabrAutoplayDeadline(() => {
      if (!autoplayAttempt.expire()) return;
      pendingPlayRef.current = false;
      video.autoplay = false;
      engine.pause();
    });
    const unconfirmAutoplay = confirmAutoplayOnPlaying(video, autoplayAttempt, autoplayDeadline);
    const unguardAutoplay = guardAutoplay(video, autoplayAttempt, () => engine.pause());
    const startAutoplay = () => {
      if (!engineLoaded || video.readyState < 3) return;
      if (!wantsAutoplay() && !pendingPlayRef.current) return;
      if (!autoplayAttempt.begin()) return;
      autoplayDeadline.arm();
      void playEngine()
        .then(() => {
          autoplayDeadline.clear();
          if (autoplayAttempt.isExpired) engine.pause();
          else autoplayAttempt.resolve();
        })
        .catch((error: unknown) => {
          autoplayDeadline.clear();
          if (!autoplayAttempt.reject(error)) {
            pendingPlayRef.current = false;
            video.autoplay = false;
          }
        });
    };
    video.addEventListener("canplay", startAutoplay);
    const autoplayTimer = window.setInterval(startAutoplay, 250);
    const unregisterControls = registerSabrVidstackControls(video, {
      play: () => {
        pendingPlayRef.current = true;
        seekRef.current.play = true;
        video.autoplay = true;
        if (!engineLoaded) return Promise.resolve();
        return playEngine();
      },
      pause: (userInitiated = false) => {
        if (!userInitiated && pendingPlayRef.current && !autoplayAttempt.isConfirmed) return;
        pendingPlayRef.current = false;
        seekRef.current.play = false;
        autoplayAttempt.resolve();
        video.autoplay = false;
        return engine.pause();
      },
      seek: seekEngine,
      isTransitioning: () => seekingRef.current,
      isApplyingTransientMediaState: () => engine.isApplyingTransientMediaState(),
    });
    repair.follow(() =>
      seekingRef.current
        ? { positionMs: seekRef.current.targetMs, play: seekRef.current.play }
        : {
            positionMs: sabrResumePositionMs(video),
            play:
              !video.paused ||
              pendingPlayRef.current ||
              (wantsAutoplay() && !autoplayAttempt.isConfirmed),
          },
    );
    void engine
      .load()
      .then(() => {
        engineLoaded = true;
        setEngineReady(true);
        if (!replacingVideo) settlePlaybackRate();
        startAutoplay();
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) reportError(error);
      });
    latestHandlers().onSeekReady(seekEngine);
    latestHandlers().onPositionReaderChange(() => positionMs(video));
    return () => {
      offSeekTargets();
      captureCleanupPosition(video, videoHandoffRef.current, config.videoId);
      stopPlaybackTrace();
      stopStartupReport();
      unguardAutoplay();
      unregisterControls();
      unregisterMediaElementObservers();
      unregisterNativePause();
      unconfirmAutoplay();
      offPosition();
      video.removeEventListener("canplay", startAutoplay);
      window.clearInterval(autoplayTimer);
      autoplayDeadline.clear();
      engine.destroy();
      engineRef.current = null;
      setEngineReady(false);
      pendingPlayRef.current = false;
      autoplayAttempt.reset();
      cancelPendingSabrSeek(seekingRef);
      seekingRef.current = false;
      latestHandlers().onSeekStateChange(false);
      video.autoplay = false;
      latestHandlers().onPositionReaderChange(null);
    };
  }, [
    config.videoId,
    latestConfig,
    latestHandlers,
    latestStartTime,
    playbackRate,
    repair,
    reportError,
    restarts,
    retryKey,
    video,
  ]);
  return null;
}
