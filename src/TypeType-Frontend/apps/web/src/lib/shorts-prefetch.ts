import { sabrBootstrapQueryOptions, streamQueryOptions } from "../hooks/use-stream";
import { sabrBootstrapEndpoint } from "./stream-request";

const PREFETCH_AHEAD = 2;

export function shortsPrefetchQueries(
  shortIds: string[],
  index: number,
  useAuthenticatedStream: boolean,
): ReturnType<typeof streamQueryOptions>[] {
  return shortIds
    .slice(index + 1, index + 1 + PREFETCH_AHEAD)
    .map((id) => streamQueryOptions(id, useAuthenticatedStream));
}

// The server opens the playback of a Short with its bootstrap, the longest part of the wait after a swipe.
export function shortsPrepareQuery(
  next: string | undefined,
  useAuthenticatedStream: boolean,
): ReturnType<typeof sabrBootstrapQueryOptions> | null {
  if (!next || !sabrBootstrapEndpoint(next)) return null;
  return sabrBootstrapQueryOptions(next, useAuthenticatedStream);
}
