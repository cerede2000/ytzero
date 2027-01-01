import { expect, test } from "bun:test";
import { resolvePastedLink } from "../src/lib/pasted-link";

const ORIGIN = "https://my.instance.example";
const OTHER = "https://other.instance.example";

function open(text: string, twitch = true): string | null {
  const link = resolvePastedLink(text, { twitch, origin: ORIGIN });
  if (!link) return null;
  return "path" in link ? link.path : `b23:${link.bilibiliShortCode}`;
}

function check(cases: Record<string, string | null>) {
  for (const [text, path] of Object.entries(cases))
    expect([text, open(text)]).toEqual([text, path]);
}

const season = (mid: number, id: number) =>
  `/playlist?${new URLSearchParams({
    url: `https://www.bilibili.com/medialist/play/${mid}?business=space_collection&business_id=${id}`,
  }).toString()}`;

test("opens every kind of YouTube link", () => {
  const video = "/watch?v=dQw4w9WgXcQ";
  check({
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share": video,
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ": video,
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=x": video,
    "youtube.com/watch?v=dQw4w9WgXcQ": video,
    "https://youtu.be/dQw4w9WgXcQ?si=abc&t=42": `${video}&t=42`,
    "https://www.youtube.com/live/dQw4w9WgXcQ": video,
    "https://www.youtube.com/shorts/dQw4w9WgXcQ": video,
    "https://www.youtube.com/embed/dQw4w9WgXcQ?start=30": `${video}&t=30`,
    "https://www.youtube.com/playlist?list=PLabcdefghij123456": "/playlist?list=PLabcdefghij123456",
    "https://www.youtube.com/embed/videoseries?list=PLabcdefghij123456":
      "/playlist?list=PLabcdefghij123456",
    "https://www.youtube.com/@Handle": "/channel/youtube/@Handle",
    "https://www.youtube.com/@Handle/streams": "/channel/youtube/@Handle?tab=live",
    "https://www.youtube.com/channel/UCrPseYLGpNygVi34QpGNqpA":
      "/channel/youtube/UCrPseYLGpNygVi34QpGNqpA",
    "https://www.youtube.com/elevenchars":
      "/channel?url=https%3A%2F%2Fwww.youtube.com%2Felevenchars",
    "https://www.youtube.com/results?search_query=cats": "/search?q=cats&service=0",
  });
});

test("opens every kind of BiliBili link", () => {
  const video = "/watch?v=BV1xx411c7mD";
  check({
    "https://www.bilibili.com/video/BV1xx411c7mD/?spm_id_from=333": video,
    "https://m.bilibili.com/video/BV1xx411c7mD": video,
    "https://www.bilibili.com/video/BV1xx411c7mD?p=3": "/watch?v=BV1xx411c7mD%3Fp%3D3",
    "https://www.bilibili.com/video/av170001": "/watch?v=BV17x411w7KC",
    "https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&page=1": video,
    "https://www.bilibili.com/list/watchlater?bvid=BV1xx411c7mD": video,
    BV1xx411c7mD: video,
    av170001: "/watch?v=BV17x411w7KC",
    "https://live.bilibili.com/7734200": "/watch?v=bililive.7734200",
    "https://space.bilibili.com/546195": "/channel/bilibili/546195",
    "https://m.bilibili.com/space/546195": "/channel/bilibili/546195",
    "https://space.bilibili.com/546195/lists/1903592?type=season": season(546195, 1903592),
    "https://space.bilibili.com/546195/channel/collectiondetail?sid=1903592": season(
      546195,
      1903592,
    ),
    "https://b23.tv/AbC123x": "b23:AbC123x",
    "【一个标题】 https://b23.tv/AbC123x": "b23:AbC123x",
  });
});

test("opens every kind of NicoNico link", () => {
  check({
    "https://www.nicovideo.jp/watch/sm9": "/watch?v=sm9",
    "https://sp.nicovideo.jp/watch/sm9": "/watch?v=sm9",
    "https://nico.ms/sm9": "/watch?v=sm9",
    " SM9 ": "/watch?v=sm9",
    "https://live.nicovideo.jp/watch/lv345123": "/watch?v=nicolive.lv345123",
    "https://nico.ms/lv345123": "/watch?v=nicolive.lv345123",
    "https://www.nicovideo.jp/user/9937126": "/channel/niconico/9937126",
    "https://www.nicovideo.jp/user/9937126/mylist/20661414": "/playlist?list=nicomylist.20661414",
    "https://nico.ms/series/213751": "/playlist?list=nicoseries.213751",
    "https://ch.nicovideo.jp/some-channel":
      "/channel?url=https%3A%2F%2Fch.nicovideo.jp%2Fsome-channel",
  });
});

test("opens every kind of Twitch link when Twitch is enabled", () => {
  check({
    "https://www.twitch.tv/SomeChannel": "/twitch/watch?c=somechannel",
    "twitch.tv/somechannel": "/twitch/watch?c=somechannel",
    "https://www.twitch.tv/videos/2928081988?t=1h2m3s": "/twitch/watch?v=2928081988&t=3723",
    "https://www.twitch.tv/somechannel/video/2928081988": "/twitch/watch?v=2928081988",
    "https://player.twitch.tv/?channel=somechannel&parent=a.example": "/twitch/watch?c=somechannel",
    "https://clips.twitch.tv/NiceIronicTomato-abc": "/twitch/watch?clip=NiceIronicTomato-abc",
    "https://clips.twitch.tv/embed?clip=NiceIronicTomato-abc":
      "/twitch/watch?clip=NiceIronicTomato-abc",
    "https://www.twitch.tv/directory/category/just-chatting": "/twitch/category/just-chatting",
  });
  expect(open("https://www.twitch.tv/SomeChannel", false)).toBeNull();
});

test("opens links copied from TypeType, on this instance or another", () => {
  check({
    [`${ORIGIN}/playlists/0b6cf2bc-6f1a-4c39-8c55-7e1f7a1f0a11`]:
      "/playlists/0b6cf2bc-6f1a-4c39-8c55-7e1f7a1f0a11",
    [`${OTHER}/watch?v=qWOUpSXS63Y`]: "/watch?v=qWOUpSXS63Y",
    "other.instance.example/watch?v=qWOUpSXS63Y&t=90": "/watch?v=qWOUpSXS63Y&t=90",
    [`${OTHER}/watch?v=sm9&list=nicomylist.20661414`]: "/watch?v=sm9&list=nicomylist.20661414",
    [`${OTHER}/watch?v=BV1xx411c7mD%3Fp%3D3`]: "/watch?v=BV1xx411c7mD%3Fp%3D3",
    [`${OTHER}/watch?v=bililive.7734200`]: "/watch?v=bililive.7734200",
    [`${OTHER}/watch?v=a7&list=0b6cf2bc-6f1a-4c39-8c55-7e1f7a1f0a11`]: null,
    [`${OTHER}/shorts/qWOUpSXS63Y`]: "/shorts/qWOUpSXS63Y",
    [`${OTHER}/embed/qWOUpSXS63Y`]: "/watch?v=qWOUpSXS63Y",
    [`${OTHER}/channel/youtube/@Handle?tab=live`]: "/channel/youtube/@Handle?tab=live",
    [`${OTHER}/channel/bilibili/546195`]: "/channel/bilibili/546195",
    [`${OTHER}/channel/UCrPseYLGpNygVi34QpGNqpA`]: "/channel/youtube/UCrPseYLGpNygVi34QpGNqpA",
    [`${OTHER}/playlist?list=PLabcdefghij123456`]: "/playlist?list=PLabcdefghij123456",
    [`${OTHER}${season(546195, 1903592)}`]: season(546195, 1903592),
    [`${OTHER}/twitch/watch?c=somechannel`]: "/twitch/watch?c=somechannel",
    [`${OTHER}/search?q=cats&service=0`]: "/search?q=cats&service=0",
  });
});

test("keeps ordinary searches and other sites as searches", () => {
  for (const text of [
    "cats",
    "sm",
    "small talk",
    "sm9 review",
    "av",
    "AC/DC",
    "node.js",
    "and/or",
    "1/2",
    "https://example.com/page",
    "https://example.com/search?q=cats",
    "https://youtu.be/dQw4w9WgXcQ or https://youtu.be/aaaaaaaaaaa",
    "https://youtube.com.evil.example/playlist?list=<script>",
    "https://",
  ]) {
    expect([text, open(text)]).toEqual([text, null]);
  }
});
