import { useNavigate } from "@tanstack/react-router";
import { useUiStore } from "../stores/ui-store";
import { useCurrentSettings } from "./use-current-settings";
import { usePastedLink } from "./use-pasted-link";
import { useSearchHistory } from "./use-search-history";
import { useTwitchEnabled } from "./use-twitch";

type Params = {
  onClose: () => void;
};

export function useSearchOverlayNavigation({ onClose }: Params) {
  const navigate = useNavigate();
  const { settings } = useCurrentSettings();
  const service = settings.defaultService;
  const { add } = useSearchHistory();
  const openPastedLink = usePastedLink();
  const twitchEnabled = useTwitchEnabled();
  const twitchSelected = useUiStore((state) => state.searchTwitch);
  const searchTwitch = twitchSelected && twitchEnabled;

  function search(term: string, selectedService: number) {
    add.mutate(term);
    if (searchTwitch) navigate({ to: "/twitch/search", search: { q: term } });
    else navigate({ to: "/search", search: { q: term, service: selectedService } });
  }

  function navigateAndClose(term: string, selectedService: number = service) {
    const trimmed = term.trim();
    if (!trimmed) return;
    const uid = trimmed.match(/^uid[:：\s]+(\d{1,20})$/i)?.[1];
    if (uid && selectedService === 5 && !searchTwitch) {
      navigate({
        to: "/channel/$provider/$channelId",
        params: { provider: "bilibili", channelId: uid },
        search: {},
      });
    } else if (!openPastedLink(trimmed, () => search(trimmed, selectedService))) {
      search(trimmed, selectedService);
    }
    onClose();
  }

  return { service, navigateAndClose };
}
