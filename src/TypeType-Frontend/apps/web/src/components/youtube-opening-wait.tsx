import { useYoutubeRepairLine } from "../hooks/use-youtube-repair-line";
import { PageSpinner } from "./page-spinner";
import { YoutubeRepairLine } from "./youtube-repair-line";
import { YoutubeWaitPoster } from "./youtube-wait-poster";

type Props = {
  waiting: boolean;
  poster?: string;
  fullScreen?: boolean;
};

export function YoutubeOpeningWait({ waiting, poster, fullScreen = false }: Props) {
  const line = useYoutubeRepairLine(waiting);
  return (
    <div
      className={`dark-surface overflow-hidden ${fullScreen ? "fixed inset-0" : "relative h-full w-full bg-black"}`}
    >
      <PageSpinner fullScreen={fullScreen} />
      <div className="absolute inset-0 z-50">
        {waiting && poster && (
          <YoutubeWaitPoster poster={poster} shown={line !== null} size={fullScreen ? 120 : 88} />
        )}
        <YoutubeRepairLine text={line} />
      </div>
    </div>
  );
}
