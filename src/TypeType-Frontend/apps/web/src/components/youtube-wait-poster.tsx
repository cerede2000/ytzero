import { ReactionGif } from "./reaction-gif";

type Props = {
  poster: string;
  shown: boolean;
  size: number;
};

export function YoutubeWaitPoster({ poster, shown, size }: Props) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-[11] transition-opacity duration-700 motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`}
    >
      <img src={poster} alt="" className="h-full w-full object-cover" />
      <div className="absolute inset-0 grid place-content-center bg-black/40">
        <ReactionGif kind="loading" size={size} className="loading-mascot" />
      </div>
    </div>
  );
}
