import type { ShortsNextRequest, ShortsNextResponse } from "../types/shorts";
import { ApiError } from "./api";
import { fetchSearch } from "./api-discovery";
import { fetchNextShorts, fetchShortsRecommendations } from "./api-recommendations";

type ShortsPage = ShortsNextResponse & { cursor?: string };

const YOUTUBE = 0;
const OLD_PAGE = 30;

const missing = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 405);

// A server older than this page has no such route: it gives the same list to everyone, in pages.
export async function shortsPage(
  body: ShortsNextRequest,
  signedIn: boolean,
  cursor: string | undefined,
): Promise<ShortsPage> {
  if (cursor === undefined) {
    try {
      // An empty page is never the end: new Shorts are found every few minutes, even for someone who saw them all.
      return { ...(await fetchNextShorts(body)), hasMore: true };
    } catch (error) {
      if (!missing(error)) throw error;
    }
  }
  const old = { preparing: false, kept: true };
  if (signedIn) {
    const page = await fetchShortsRecommendations(OLD_PAGE, cursor || undefined);
    return { ...old, items: page.items, hasMore: page.hasMore, cursor: page.nextCursor ?? "" };
  }
  const page = await fetchSearch("shorts", YOUTUBE, cursor || undefined);
  return {
    ...old,
    items: page.items,
    hasMore: page.nextpage !== null,
    cursor: page.nextpage ?? "",
  };
}
