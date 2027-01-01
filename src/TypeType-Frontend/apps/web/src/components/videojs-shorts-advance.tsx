import { Menu, useMedia } from "@videojs/react";
import { ListVideo } from "lucide-react";
import { useEffect } from "react";
import { useCurrentSettings } from "../hooks/use-current-settings";
import { useSettings } from "../hooks/use-settings";
import { BAR_MENU_ITEM } from "../lib/videojs-menu-classes";
import { m } from "../paraglide/messages.js";
import { MenuSwitch, RowLabel } from "./videojs-menu-section";

export function VideoJsShortsAdvanceItem() {
  const { settings, update } = useSettings();
  return (
    <Menu.CheckboxItem
      checked={settings.shortsAutoAdvance}
      onCheckedChange={(checked: boolean) => update.mutate({ shortsAutoAdvance: checked })}
      className={`${BAR_MENU_ITEM} min-h-12`}
    >
      <RowLabel icon={ListVideo} label={m.shorts_auto_advance()} />
      <MenuSwitch on={settings.shortsAutoAdvance} />
    </Menu.CheckboxItem>
  );
}

// A looping video never ends, so the page is not told to move on.
export function useShortsLoop() {
  const media = useMedia() as { loop?: boolean } | null;
  const loop = !useCurrentSettings().settings.shortsAutoAdvance;
  useEffect(() => {
    if (media) media.loop = loop;
  }, [media, loop]);
}
