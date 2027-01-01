import { useRouter } from "@tanstack/react-router";
import { resolveBilibiliShortLink } from "../lib/api-short-link";
import { resolvePastedLink } from "../lib/pasted-link";
import { useTwitchEnabled } from "./use-twitch";

// Opens the page a pasted link leads to, and says whether there was one. `onUnknown` runs when a b23.tv share link
// turns out to lead nowhere TypeType can follow.
export function usePastedLink(): (text: string, onUnknown: () => void) => boolean {
  const router = useRouter();
  const twitch = useTwitchEnabled();
  return (text, onUnknown) => {
    const options = { twitch, origin: window.location.origin };
    const link = resolvePastedLink(text, options);
    if (!link) return false;
    if ("path" in link) {
      router.history.push(link.path);
      return true;
    }
    resolveBilibiliShortLink(link.bilibiliShortCode)
      .then((target) => {
        const resolved = resolvePastedLink(target, options);
        if (resolved && "path" in resolved) router.history.push(resolved.path);
        else onUnknown();
      })
      .catch(onUnknown);
    return true;
  };
}
