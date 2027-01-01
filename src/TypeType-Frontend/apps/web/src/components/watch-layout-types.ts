import type { VideoStream } from "../types/stream";

export type WatchLayoutProps = {
  stream: VideoStream;
  startTime: number;
  currentParam: string;
  navigating: boolean;
  list?: string;
  shuffle?: string;
  /** The related videos are on their way: their column keeps its place. */
  relatedPending: boolean;
  streamLoadedAt: number;
  onStreamExpired: () => void;
};
