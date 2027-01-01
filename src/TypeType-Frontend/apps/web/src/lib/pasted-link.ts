import { bilibiliBvidFromAvid } from "./bilibili-av";
import { bilibiliShortCode, resolveInternalLink, unwrapRedirectLink } from "./internal-link";
import { typetypeLinkPath } from "./typetype-link";

export type PastedLink = { path: string } | { bilibiliShortCode: string };
type Options = { twitch: boolean; origin: string };

const NICONICO_ID = /^(?:sm|nm|so|lv)\d{1,12}$/i;
const BILIBILI_AV_ID = /^av(\d{1,16})$/i;
const BILIBILI_ID = /^BV1[A-Za-z0-9]{9}$/;
const WITHOUT_SCHEME = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d{1,5})?\/\S+$/i;
const LINKS = /https?:\/\/[^\s<>"“”「」【】]+/gi;

function linkFromId(text: string): string | null {
  if (NICONICO_ID.test(text)) return `https://nico.ms/${text.toLowerCase()}`;
  if (BILIBILI_ID.test(text)) return `https://www.bilibili.com/video/${text}`;
  const bvid = bilibiliBvidFromAvid(text.match(BILIBILI_AV_ID)?.[1] ?? "");
  return bvid ? `https://www.bilibili.com/video/${bvid}` : null;
}

// The share buttons of phone apps copy the title along with the link, so one link among words still counts.
function linkFromText(text: string): string | null {
  const bare = text.trim().replace(/^<|>$/g, "");
  const id = linkFromId(bare);
  if (id) return id;
  if (WITHOUT_SCHEME.test(bare)) return `https://${bare}`;
  const links = bare.match(LINKS);
  return links?.length === 1 ? links[0] : null;
}

export function resolvePastedLink(text: string, options: Options): PastedLink | null {
  const link = linkFromText(text);
  if (!link) return null;
  const href = unwrapRedirectLink(link);
  const path = resolveInternalLink(href, options) ?? typetypeLinkPath(href, options);
  if (path) return { path };
  const code = bilibiliShortCode(href);
  return code ? { bilibiliShortCode: code } : null;
}
