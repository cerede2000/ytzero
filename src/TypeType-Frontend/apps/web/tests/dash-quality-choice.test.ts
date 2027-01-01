import { expect, test } from "bun:test";
import { keepPictureOnQualityChoice } from "../src/lib/dash-quality-choice";

test("a chosen quality follows the pieces already loaded instead of replacing them", () => {
  const log: string[] = [];
  const player = {
    updateSettings: (settings: { streaming?: { buffer?: { fastSwitchEnabled?: boolean } } }) =>
      log.push(`fast ${settings.streaming?.buffer?.fastSwitchEnabled}`),
    setRepresentationForTypeById: (type: string, id: string, forceReplace?: boolean) => {
      log.push(`${type} ${id} ${Boolean(forceReplace)}`);
    },
  } as unknown as Parameters<typeof keepPictureOnQualityChoice>[0];
  keepPictureOnQualityChoice(player);
  player.setRepresentationForTypeById("video", "1080", true);
  expect(log).toEqual(["fast true", "video 1080 false", "fast false"]);
  log.length = 0;
  player.setRepresentationForTypeById("video", "360");
  expect(log).toEqual(["video 360 false"]);
});
