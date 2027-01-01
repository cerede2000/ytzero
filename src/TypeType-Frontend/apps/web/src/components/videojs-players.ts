import { createPlayer, qualityFeature } from "@videojs/react";
import { liveVideoFeatures } from "@videojs/react/live-video";
import { videoFeatures } from "@videojs/react/video";
import { withCalmTime } from "../lib/calm-player-time";

export const { Player: VideoJsOnDemandPlayer } = createPlayer({
  features: withCalmTime(videoFeatures),
});

export const { Player: VideoJsLivePlayer } = createPlayer({
  features: withCalmTime([...liveVideoFeatures, qualityFeature]),
});
