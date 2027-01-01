import { prefersCalm } from "../lib/release-notice-motion";

const FILL = "absolute inset-0 size-full object-contain";

/** The product at work, smaller in a low window. A viewer who asked for less motion starts the film themselves. */
export function ReleaseNoticeFilm({ src }: { src: string }) {
  const calm = prefersCalm();
  return (
    <div className="relative aspect-video min-h-36 w-full bg-app">
      {src.includes(".mp4") ? (
        <video
          key={src}
          src={src}
          autoPlay={!calm}
          controls={calm}
          loop
          muted
          playsInline
          disablePictureInPicture
          className={FILL}
        />
      ) : (
        <img key={src} src={src} alt="" className={FILL} />
      )}
    </div>
  );
}
