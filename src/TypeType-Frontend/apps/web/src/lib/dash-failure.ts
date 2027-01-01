import type * as dashjs from "dashjs";
import { DashTransientErrorGuard } from "./dash-transient-error-guard";
import { isDeadMediaLink } from "./dead-media-link";

type Player = Pick<
  dashjs.MediaPlayerClass,
  "on" | "off" | "addResponseInterceptor" | "removeResponseInterceptor"
>;
type ResponseInterceptor = Parameters<Player["addResponseInterceptor"]>[0];

// The Video.js DASH adapter keeps the errors of dash.js to itself: without this the page never learns that playback
// has stopped, and never asks for new addresses.
export function attachDashFailure(player: Player, onFailure: () => void): () => void {
  let reported = false;
  const report = () => {
    if (reported) return;
    reported = true;
    onFailure();
  };
  const guard = new DashTransientErrorGuard(report);
  const onError = (detail: unknown) => {
    if (!guard.absorb(detail)) report();
  };
  const onProgress = () => guard.recordProgress();
  const onSource = () => {
    reported = false;
    guard.reset();
  };
  const onResponse: ResponseInterceptor = (response) => {
    if (isDeadMediaLink(response.request.url, response.status)) report();
    return Promise.resolve(response);
  };
  player.on("error", onError);
  player.on("playbackTimeUpdated", onProgress);
  player.on("manifestLoadingStarted", onSource);
  player.addResponseInterceptor(onResponse);
  return () => {
    guard.reset();
    player.off("error", onError);
    player.off("playbackTimeUpdated", onProgress);
    player.off("manifestLoadingStarted", onSource);
    player.removeResponseInterceptor(onResponse);
  };
}
