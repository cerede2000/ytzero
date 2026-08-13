export type WatchSourceMode = "youtube" | "ask" | "download";
export type SourceChoice = "undecided" | "remote" | "wait";
export type PlayerKind = "loading" | "local" | "youtube" | "direct" | "blocked" | "choice" | "waiting" | "stream";

export function shouldFallbackToDirectStream(errorCode: number | null): boolean {
  return errorCode === 100 || errorCode === 101 || errorCode === 150;
}

export function shouldLatchCompletedDownload(
  playerKind: PlayerKind,
  previousStatus: string | null,
  nextStatus: string | null,
): boolean {
  if (nextStatus !== "done") return false;
  if (playerKind === "stream") return true;
  return playerKind === "youtube" && (previousStatus === "queued" || previousStatus === "downloading");
}

export function resolvePlayerKind(input: {
  hasVideo: boolean;
  isLive: boolean;
  isUpcoming?: boolean;
  downloadStatus: string | null;
  isLocal?: boolean;
  embeddable?: number | null;
  localMediaSource?: "download" | "tubearchivist" | null;
  playerSource: "auto" | "youtube";
  defaultPlayer: "youtube" | "direct";
  directFallback: boolean;
  playbackPolicyReady: boolean;
  childDownloadsOnly: boolean;
  sourceChoice: SourceChoice;
  watchMode: WatchSourceMode;
  streamingEnabled: boolean;
  keepStreamingAfterDownload: boolean;
  // "youtube" = embed first (drop to the direct stream only if it can't play);
  // "stream" = the experimental stream first. Defaults to "youtube".
  defaultSource?: "youtube" | "stream";
  // The YouTube embed reported it can't play (embedding disabled / unavailable).
  iframeFallback?: boolean;
  // Audio mode is wanted but the loaded video it is judged against is not here yet.
  audioModePending?: boolean;
}): PlayerKind {
  // Local-channel media must never route through a YouTube or yt-dlp source.
  if (input.hasVideo && input.isLocal) return "local";
  const remoteForcedToYouTube = input.playerSource === "youtube";
  const wantsRemote = input.sourceChoice === "remote" || input.watchMode === "youtube";
  const streamEligible = input.streamingEnabled && input.defaultPlayer !== "direct" && !input.directFallback && !remoteForcedToYouTube && input.sourceChoice !== "remote";
  const canStream = input.hasVideo && streamEligible;
  // A stream is not a stable local file. Even if an old download row exists,
  // always use YouTube while the broadcast is live or scheduled.
  if (input.hasVideo && input.isLive) return "youtube";
  // Finishing the background download must not tear down a stream that is
  // already playing. The viewer explicitly hands off to the local file.
  if (canStream && input.keepStreamingAfterDownload && input.downloadStatus === "done") return "stream";
  // The fast background download finished: switch to the local file, which
  // seeks natively and perfectly (the streaming path hands off to it here).
  if (input.hasVideo && (input.downloadStatus === "done" || input.localMediaSource === "tubearchivist") && input.playerSource === "auto") return "local";
  if (!input.playbackPolicyReady) return "loading";
  // An external video is being imported. Do not mount the YouTube iframe in
  // the short gap before its library row arrives: it can only claim that the
  // video is unavailable, while streaming will take over as soon as it does.
  if (!input.hasVideo && streamEligible) return "loading";
  if (input.hasVideo && input.childDownloadsOnly) return "blocked";
  // A video with no muxed/progressive format routes here (sourceChoice "wait") to
  // download-and-play; checked first so it works whichever default is set.
  if (input.hasVideo && input.sourceChoice === "wait") return "waiting";
  // When streaming applies, the default source decides: "stream" opens on the
  // stream; "youtube" (default) uses the embed and only drops to a stream when
  // the embed can't play (iframeFallback). With streaming off, the watchMode
  // preference below takes over.
  if (canStream) {
    if ((input.defaultSource ?? "youtube") === "stream") return "stream";
    if (input.iframeFallback) return "stream";
    return "youtube";
  }
  if (input.hasVideo && input.watchMode === "download" && input.sourceChoice !== "youtube") return "waiting";
  if (input.hasVideo && input.watchMode === "ask" && input.sourceChoice === "undecided") return "choice";
  if (input.hasVideo && (input.embeddable === 0 || (!remoteForcedToYouTube && (input.directFallback || (wantsRemote && input.defaultPlayer === "direct"))))) return "direct";
  return "youtube";
}
