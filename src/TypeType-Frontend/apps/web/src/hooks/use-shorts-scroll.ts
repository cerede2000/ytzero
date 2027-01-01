import {
  type RefObject,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isEditableTarget } from "../components/player-hotkeys-utils";
import { createShortsWheel } from "../lib/shorts-wheel";

const SETTLED_MS = 140;
const KEY_REPEAT_MS = 260;
const OWN_KEYS = "[role='menu'], [role='slider'], dialog, [role='dialog'], [data-shorts-panel]";
const OWN_WHEEL = "[role='menu'], [data-shorts-wheel]";
const KEY_STEPS: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };

type Params = {
  scroller: RefObject<HTMLDivElement | null>;
  count: number;
};

const within = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

const smooth = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";

// The Shorts are a real scrolling list that snaps on each one, so a finger drags it and the keys, the buttons and the
// wheel slide it. A Short becomes the active one half way; the one that leaves stays until the list is still.
export function useShortsScroll({ scroller, count }: Params) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const indexRef = useRef(0);
  const goalRef = useRef<number | null>(null);
  // Measured only when the list is resized: reading it on every scroll event forced a page layout each time.
  const heightRef = useRef(0);
  const countRef = useRef(count);
  countRef.current = count;

  const activate = useCallback((next: number) => {
    if (next === indexRef.current) return;
    // Before the list is measured it opens on a Short instead of sliding to it, and no scroll would end that slide.
    const previous = heightRef.current === 0 ? null : indexRef.current;
    indexRef.current = next;
    // The next player is built in small steps, so the list keeps sliding meanwhile.
    startTransition(() => {
      setLeaving(previous);
      setIndex(next);
    });
  }, []);

  const moveTo = useCallback(
    (target: number, behavior: ScrollBehavior = "instant") => {
      const next = Math.min(countRef.current - 1, Math.max(0, target));
      if (next < 0 || next === (goalRef.current ?? indexRef.current)) return;
      if (heightRef.current === 0) {
        activate(next);
        return;
      }
      goalRef.current = next;
      scroller.current?.scrollTo({ top: next * heightRef.current, behavior });
    },
    [activate, scroller],
  );

  const moveBy = useCallback(
    (delta: number) => moveTo((goalRef.current ?? indexRef.current) + delta, smooth()),
    [moveTo],
  );

  const ready = count > 0;
  useEffect(() => {
    const list = scroller.current;
    if (!ready || !list) return;
    let settled: ReturnType<typeof setTimeout> | undefined;
    const place = () => Math.round(list.scrollTop / Math.max(1, heightRef.current));
    const settle = () => {
      goalRef.current = null;
      activate(place());
      setLeaving(null);
    };
    const onScroll = () => {
      if (heightRef.current === 0) return;
      clearTimeout(settled);
      settled = setTimeout(settle, SETTLED_MS);
      const near = place();
      // Two quick presses slide over a Short without opening it.
      if (goalRef.current === null || goalRef.current === near) activate(near);
    };
    const turn = createShortsWheel();
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || within(event.target, OWN_WHEEL)) return;
      event.preventDefault();
      const delta = turn(event.deltaY, performance.now());
      if (delta !== 0) moveBy(delta);
    };
    const resized = new ResizeObserver(() => {
      const next = list.querySelector<HTMLElement>("[data-shorts-slide]")?.offsetHeight ?? 0;
      if (next === heightRef.current || next === 0) return;
      heightRef.current = next;
      list.scrollTo({ top: indexRef.current * next, behavior: "instant" });
    });
    resized.observe(list);
    list.addEventListener("scroll", onScroll, { passive: true });
    list.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(settled);
      resized.disconnect();
      list.removeEventListener("scroll", onScroll);
      list.removeEventListener("wheel", onWheel);
    };
  }, [activate, moveBy, ready, scroller]);

  useLayoutEffect(() => {
    if (count > 0 && indexRef.current >= count) activate(count - 1);
  }, [activate, count]);

  useEffect(() => {
    let movedAt = Number.NEGATIVE_INFINITY;
    const onKeyDown = (event: KeyboardEvent) => {
      const delta = KEY_STEPS[event.key];
      if (!delta || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.fullscreenElement || isEditableTarget(event.target)) return;
      if (within(event.target, OWN_KEYS)) return;
      event.preventDefault();
      event.stopPropagation();
      const now = performance.now();
      if (event.repeat && now - movedAt < KEY_REPEAT_MS) return;
      movedAt = now;
      moveBy(delta);
    };
    // Ahead of the players, whose own arrows change the volume.
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [moveBy]);

  return { index, leaving, moveBy, moveTo };
}
