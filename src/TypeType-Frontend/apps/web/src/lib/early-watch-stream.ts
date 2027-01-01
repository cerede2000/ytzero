import { parseStartTime } from "./parse-start-time";
import { toWatchSourceUrl } from "./watch-url";

export type EarlyWatchStream = { url: string; startSeconds: number };

export function earlyWatchStream(
  pathname: string,
  search: Record<string, unknown>,
  authReady: boolean,
): EarlyWatchStream | null {
  if (pathname !== "/watch" || !authReady) return null;
  const v = typeof search.v === "string" ? search.v.trim() : "";
  if (v === "") return null;
  const url = toWatchSourceUrl(v);
  if (!url.startsWith("http")) return null;
  const { t } = search;
  return {
    url,
    startSeconds: typeof t === "string" || typeof t === "number" ? parseStartTime(t) : 0,
  };
}

type Press = Pick<
  PointerEvent,
  "altKey" | "button" | "ctrlKey" | "metaKey" | "pointerType" | "shiftKey"
>;

/** The video that a press of the main mouse button on this link is about to open in this page. */
export function pressedWatchStream(
  press: Press,
  link: Pick<HTMLAnchorElement, "href" | "target"> | null,
  pageOrigin: string,
  authReady: boolean,
): EarlyWatchStream | null {
  if (press.pointerType !== "mouse" || press.button !== 0) return null;
  if (press.ctrlKey || press.metaKey || press.shiftKey || press.altKey) return null;
  if (!link?.href || (link.target && link.target !== "_self")) return null;
  const { origin, pathname, searchParams } = new URL(link.href);
  if (origin !== pageOrigin) return null;
  return earlyWatchStream(pathname, Object.fromEntries(searchParams), authReady);
}
