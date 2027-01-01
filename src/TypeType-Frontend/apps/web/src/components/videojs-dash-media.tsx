import { type DashAdapter, DashVideo } from "@videojs/react/media/dash-video";
import { type ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { attachBilibiliDash } from "../lib/dash-bilibili-behaviour";
import { attachDashFailure } from "../lib/dash-failure";
import { registerDashPlayer } from "../lib/dash-player-registration";
import { buildDashStreamingSettings } from "../lib/dash-streaming-settings";
import type { Provider } from "../lib/provider";
import type { VideoJsMediaElementProps } from "./videojs-media-props";

type Props = VideoJsMediaElementProps & {
  src: string;
  provider?: Provider;
  children: ReactNode;
};

export default function VideoJsDashMedia({
  src,
  provider,
  mediaRef,
  mediaProps,
  onFailure,
  children,
}: Props) {
  const engine = useRef<DashAdapter["engine"] | null>(null);
  const report = useRef(onFailure);
  report.current = onFailure;
  const source = useMemo(
    () => ({ src, engine: { dashJs: { streaming: buildDashStreamingSettings(provider) } } }),
    [src, provider],
  );
  const onAdapter = useCallback(
    (adapter: DashAdapter | null) => {
      engine.current = adapter?.engine ?? null;
      registerDashPlayer(engine.current);
      if (adapter && provider === "bilibili") attachBilibiliDash(adapter.engine);
    },
    [provider],
  );
  useEffect(() => {
    if (engine.current) return attachDashFailure(engine.current, () => report.current());
  }, []);
  return (
    <DashVideo ref={mediaRef} mediaRef={onAdapter} {...mediaProps} source={source}>
      {children}
    </DashVideo>
  );
}
