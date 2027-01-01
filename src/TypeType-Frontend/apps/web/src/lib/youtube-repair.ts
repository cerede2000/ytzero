import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { ApiError } from "./api";
import type { YoutubeAccess } from "./server-status";

const REFUSED_CODE = "provider_access_blocked";

// Older servers send the same code without saying whether they are changing connection.
export function youtubeRefusal(error: unknown): YoutubeAccess | null {
  if (!(error instanceof ApiError) || error.code !== REFUSED_CODE) return null;
  const recovering = error.details?.recovering;
  if (typeof recovering !== "boolean") return null;
  return recovering ? "recovering" : "blocked";
}

export function isYoutubeRepairing(error: unknown): boolean {
  return youtubeRefusal(error) === "recovering";
}

// A page waits for the whole repair; a prefetch nobody is looking at gives up like any other failure.
export function repairWaiter() {
  let watched = () => false;
  return {
    follow: (client: QueryClient, queryKey: QueryKey) => {
      const query = client.getQueryCache().find({ queryKey, exact: true });
      watched = () => (query?.getObserversCount() ?? 0) > 0;
    },
    waits: (error: unknown) => isYoutubeRepairing(error) && watched(),
  };
}
