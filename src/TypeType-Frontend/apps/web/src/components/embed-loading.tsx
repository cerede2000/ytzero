import { YoutubeOpeningWait } from "./youtube-opening-wait";

type Props = {
  repairing?: boolean;
  poster?: string;
};

export function EmbedLoading({ repairing = false, poster }: Props) {
  return <YoutubeOpeningWait waiting={repairing} poster={poster} fullScreen />;
}
