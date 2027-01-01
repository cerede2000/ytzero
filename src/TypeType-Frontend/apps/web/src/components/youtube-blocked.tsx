import { m } from "../paraglide/messages.js";

type Props = {
  poster?: string;
  onRetry: () => void;
};

export function YoutubeBlocked({ poster, onRetry }: Props) {
  return (
    <div
      role="alert"
      className="dark-surface relative flex h-full w-full flex-col items-center justify-center gap-4 overflow-hidden bg-black px-4"
    >
      {poster && (
        <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-black/70" />
      <p className="relative max-w-md text-balance text-center text-base font-semibold text-white">
        {m.player_youtube_blocked()}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="relative cursor-pointer rounded-md bg-white px-5 py-2 text-sm font-medium text-black transition-opacity hover:opacity-85"
      >
        {m.ui_retry()}
      </button>
    </div>
  );
}
