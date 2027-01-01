import { type ComponentProps, Suspense } from "react";
import { useLoadedComponent } from "../hooks/use-loaded-component";
import { preloadableLazy } from "../lib/preloadable-lazy";

export const PreloadableVideoJsVideoPlayer = preloadableLazy(() =>
  import("./videojs-video-player").then((module) => module.default),
);

type Props = ComponentProps<ReturnType<typeof PreloadableVideoJsVideoPlayer.current>>;

export function LazyVideoJsVideoPlayer(props: Props) {
  const Player = useLoadedComponent(PreloadableVideoJsVideoPlayer);
  const placeholder = <div aria-hidden="true" className="h-full w-full bg-black" />;
  if (Player === null) return placeholder;
  return (
    <Suspense fallback={placeholder}>
      <Player {...props} />
    </Suspense>
  );
}
