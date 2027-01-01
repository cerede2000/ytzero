import { create } from "zustand";
import { fetchNextShorts } from "../lib/api-recommendations";
import { mapVideoItem } from "../lib/mappers";
import { createShortsRouteEntry, shortsRouteKey } from "../lib/shorts-route";
import { shortsPage } from "../lib/shorts-source";
import type { ShortPlayed } from "../types/shorts";
import type { VideoStream } from "../types/stream";

const FIRST_PAGE = 10;
const NEXT_PAGE = 6;
const EARLIER_MOST = 300;
const PENDING_MOST = 40;
const PREPARING_MS = 2_000;
const PREPARING_TRIES = 6;
const DRY_MS = 15_000;

type State = {
  // Whose visit it is: another profile starts its own.
  owner: string | null;
  visit: number;
  shorts: VideoStream[];
  loading: boolean;
  failed: boolean;
  ended: boolean;
  refused: ReadonlySet<string>;
  start: (owner: string, target?: string) => void;
  more: () => void;
  // The page is out of sight, then back: only a feed waiting for its next Shorts asks again.
  rest: () => void;
  wake: () => void;
  left: (played: ShortPlayed) => void;
  toggleRefused: (id: string) => void;
  flush: () => void;
};

const EMPTY = {
  shorts: [],
  loading: false,
  failed: false,
  ended: false,
  refused: new Set<string>(),
};

// The visit lives outside the page, so that coming back from a channel finds the same Shorts at the same place.
export const useShortsVisitStore = create<State>()((set, get) => {
  let visit = 0;
  let played: ShortPlayed[] = [];
  let earlier: ShortPlayed[] = [];
  let kept = true;
  let cursor: string | undefined;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const append = (shorts: VideoStream[]) => {
    const known = new Set(get().shorts.map((short) => shortsRouteKey(short.id)));
    const fresh = shorts.filter((short) => {
      const key = shortsRouteKey(short.id);
      if (known.has(key)) return false;
      known.add(key);
      return true;
    });
    set((state) => ({ shorts: [...state.shorts, ...fresh] }));
    return fresh.length;
  };

  const settle = (sent: ShortPlayed[], remembered: boolean) => {
    played = played.filter((item) => !sent.includes(item));
    if (!remembered) earlier = [...earlier, ...sent].slice(-EARLIER_MOST);
    kept = remembered;
  };

  const ask = async () => {
    if (get().loading || get().ended) return;
    clearTimeout(timer);
    set({ loading: true });
    const asked = visit;
    const sent = [...played];
    const { shorts, owner } = get();
    try {
      const page = await shortsPage(
        {
          service: 0,
          limit: shorts.length > 1 ? NEXT_PAGE : FIRST_PAGE,
          played: sent,
          earlier,
          pending: shorts.slice(-PENDING_MOST).map((short) => short.id),
        },
        owner !== null && owner !== "",
        cursor,
      );
      if (asked !== visit) return;
      settle(sent, page.kept);
      cursor = page.cursor;
      const fresh = append(page.items.map(mapVideoItem));
      tries = fresh === 0 ? tries + 1 : 0;
      set({ loading: false, failed: false, ended: !page.hasMore });
      // Someone standing at the end moves nothing that would ask again: it is done here, soon at first, then less often.
      if (fresh === 0 && page.hasMore) {
        timer = setTimeout(ask, tries < PREPARING_TRIES ? PREPARING_MS : DRY_MS);
      }
    } catch {
      if (asked === visit) set({ loading: false, failed: true });
    }
  };

  return {
    ...EMPTY,
    owner: null,
    visit: 0,
    start: (owner, target) => {
      visit += 1;
      clearTimeout(timer);
      if (get().owner !== owner) {
        played = [];
        earlier = [];
      }
      cursor = undefined;
      tries = 0;
      const entry = createShortsRouteEntry(target);
      set({ ...EMPTY, owner, visit, shorts: entry ? [entry] : [] });
      void ask();
    },
    more: () => void ask(),
    rest: () => clearTimeout(timer),
    wake: () => {
      if (tries > 0) void ask();
    },
    left: (item) => {
      if (!get().refused.has(item.url)) {
        played = [...played, item];
        return;
      }
      played = [...played, { ...item, notInterested: true }];
      // What was chosen before this refusal goes, except the next Short, which is ready to play.
      set((state) => {
        const place = state.shorts.findIndex((short) => short.id === item.url);
        return place < 0 ? state : { shorts: state.shorts.slice(0, place + 2) };
      });
      void ask();
    },
    toggleRefused: (id) =>
      set((state) => {
        const refused = new Set(state.refused);
        if (!refused.delete(id)) refused.add(id);
        return { refused };
      }),
    // The visit may end here: what was watched is told now, unless nothing of it would be kept.
    flush: () => {
      if (played.length === 0 || !kept || cursor !== undefined || get().loading) return;
      const sent = [...played];
      played = [];
      void fetchNextShorts(
        { service: 0, limit: 1, played: sent, earlier: [], pending: [] },
        true,
      ).catch(() => {
        played = [...sent, ...played];
      });
    },
  };
});
