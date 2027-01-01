import type * as dashjs from "dashjs";

type Player = Pick<dashjs.MediaPlayerClass, "setRepresentationForTypeById" | "updateSettings">;

function setFastSwitch(player: Player, fastSwitchEnabled: boolean): void {
  player.updateSettings({ streaming: { buffer: { fastSwitchEnabled } } });
}

// The Video.js adapter empties the buffer when the viewer chooses a quality, which froze the picture for seconds.
// Here the pieces already loaded keep playing while those that follow are fetched again in the new quality.
export function keepPictureOnQualityChoice(player: Player): void {
  const select = player.setRepresentationForTypeById;
  player.setRepresentationForTypeById = (type, id, forceReplace) => {
    if (!forceReplace) {
      select(type, id);
      return;
    }
    setFastSwitch(player, true);
    select(type, id);
    setFastSwitch(player, false);
  };
}
