import { afterAll, beforeEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ReleaseNoticeDiscord,
  ReleaseNoticeFooter,
} from "../src/components/release-notice-community";
import { ReleaseNoticeStar } from "../src/components/release-notice-star";
import { ReleaseNoticeTabs } from "../src/components/release-notice-tabs";
import { DISCORD_INVITE_URL } from "../src/lib/discord";
import {
  markNoticeSeen,
  noticeSeen,
  RELEASE_NOTES_URL,
  RELEASE_NOTICE,
} from "../src/lib/release-notice";
import { ontoStar } from "../src/lib/release-notice-motion";
import { releaseNews } from "../src/lib/release-notice-news";
import { nextTab } from "../src/lib/tab-keys";
import { useReleaseNoticeStore } from "../src/stores/release-notice-store";

const SEEN_KEY = "typetype-release-notice";
const STAR_KEY = "typetype-release-star";
const { matchMedia } = window;

beforeEach(() => {
  Object.assign(window, { matchMedia: () => ({ matches: false }) });
  window.localStorage.removeItem(SEEN_KEY);
  window.localStorage.removeItem(STAR_KEY);
  useReleaseNoticeStore.setState({ open: false, starred: true });
});

afterAll(() => {
  Object.assign(window, { matchMedia });
});

function links(html: string): string[] {
  return Array.from(html.matchAll(/<a href="([^"]*)"/g), (match) =>
    (match[1] ?? "").replaceAll("&amp;", "&"),
  );
}

test("announces 1.25 for every app, each subject with its picture and its points", () => {
  const news = releaseNews();

  expect(RELEASE_NOTICE).toBe("1.25");
  expect(news.map((app) => app.id)).toEqual(["web", "android", "apple", "tv", "appletv"]);
  for (const { subjects } of news) {
    expect(new Set(subjects.map((subject) => subject.id)).size).toBe(subjects.length);
    for (const { media, points } of subjects) {
      expect(media).toMatch(/\.(mp4|webp)/);
      expect(points.length).toBeGreaterThan(1);
      expect(new Set(points).size).toBe(points.length);
    }
  }
});

test("invites to the Discord, then links Ko-fi, Liberapay and the notes, in new tabs", () => {
  const html = renderToStaticMarkup(
    <>
      <ReleaseNoticeDiscord />
      <ReleaseNoticeFooter onClose={() => undefined} />
    </>,
  );

  expect(links(html)).toEqual([
    DISCORD_INVITE_URL,
    "https://ko-fi.com/typetypevideo",
    "https://liberapay.com/TypeType-Video",
    RELEASE_NOTES_URL,
  ]);
  expect(html.match(/target="_blank" rel="noreferrer"/g)).toHaveLength(4);
});

test("shows the notice until the viewer closes it, then never again for this release", () => {
  expect(noticeSeen()).toBe(false);

  useReleaseNoticeStore.getState().show();
  expect(noticeSeen()).toBe(false);
  useReleaseNoticeStore.getState().close();

  expect(useReleaseNoticeStore.getState().open).toBe(false);
  expect(window.localStorage.getItem(SEEN_KEY)).toBe("1.25");
});

test("shows the new notice to a viewer who only closed the previous one", () => {
  window.localStorage.setItem(SEEN_KEY, "1.24");
  expect(noticeSeen()).toBe(false);

  markNoticeSeen();
  expect(noticeSeen()).toBe(true);
});

test("keeps the star until the viewer hides it, and remembers that", () => {
  expect(renderToStaticMarkup(<ReleaseNoticeStar />)).toContain('aria-haspopup="dialog"');

  useReleaseNoticeStore.getState().setStarred(false);

  expect(useReleaseNoticeStore.getState().starred).toBe(false);
  expect(JSON.parse(window.localStorage.getItem(STAR_KEY) ?? "{}").state).toEqual({
    starred: false,
  });
});

test("only the open tab takes the Tab key, and names the panel it opens", () => {
  const [web] = releaseNews();
  const tabs = web.subjects.map(({ id, icon, name }) => ({ id, icon, label: name }));
  const html = renderToStaticMarkup(
    <ReleaseNoticeTabs
      label="Subjects"
      tabs={tabs}
      selected={1}
      panelId="panel"
      onSelect={() => undefined}
    />,
  );

  expect(html.match(/tabindex="0"/gi)).toHaveLength(1);
  expect(html).toMatch(/id="panel-tv"[^>]*aria-selected="true"[^>]*aria-controls="panel"/);
});

test("moves between tabs with the arrows, round the ends, and leaves other keys alone", () => {
  expect(nextTab("ArrowRight", 4, 5)).toBe(0);
  expect(nextTab("ArrowLeft", 0, 5)).toBe(4);
  expect(nextTab("Home", 3, 5)).toBe(0);
  expect(nextTab("End", 1, 5)).toBe(4);
  expect(nextTab("Enter", 1, 5)).toBeNull();
});

test("shrinks the window onto the middle of the star", () => {
  const dialog = { left: 100, top: 100, width: 800, height: 600 };
  const star = { left: 1000, top: 10, width: 40, height: 40 };

  expect(ontoStar(dialog, star)).toBe("translate(520px, -370px) scale(0.03)");
});
