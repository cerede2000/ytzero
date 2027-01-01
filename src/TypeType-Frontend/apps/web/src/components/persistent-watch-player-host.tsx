import { useNavigate, useRouterState } from "@tanstack/react-router";
import { GripVertical, Maximize2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CompactPlayerContext } from "../hooks/use-compact-player";
import { useMobile } from "../hooks/use-mobile";
import {
  type PlayerPosition,
  usePersistentWatchPlayerStore,
} from "../hooks/use-persistent-watch-player";
import { isPlayerOutsideViewport } from "../lib/compact-player-position";
import { pausePlayerIn } from "../lib/pause-player";
import { playerPagePath } from "../lib/persistent-player-navigation";
import { m } from "../paraglide/messages.js";
import { useUiStore } from "../stores/ui-store";
import { useWatchLayoutStore } from "../stores/watch-layout-store";
import { WatchStagePlayer } from "./watch-stage-player";

const HEADER_OFFSET = 56;
const VIEWPORT_MARGIN = 8;

type AnchorRect = { left: number; top: number; width: number; height: number };
type DragState = { offsetX: number; offsetY: number; pointerId: number };

function clampPosition(left: number, top: number, width: number, height: number): PlayerPosition {
  return {
    left: Math.min(
      Math.max(VIEWPORT_MARGIN, left),
      Math.max(VIEWPORT_MARGIN, innerWidth - width - VIEWPORT_MARGIN),
    ),
    top: Math.min(
      Math.max(HEADER_OFFSET + VIEWPORT_MARGIN, top),
      Math.max(HEADER_OFFSET + VIEWPORT_MARGIN, innerHeight - height - VIEWPORT_MARGIN),
    ),
  };
}

// The docked frame is placed with direct styles; clearing them must not drop the floating position,
// which React would not write again while it is unchanged.
const resetDirectFrameStyles = (
  frame: HTMLDivElement | null,
  floatingPosition: PlayerPosition | null,
) => {
  if (!frame) return;
  frame.style.top = floatingPosition ? `${floatingPosition.top}px` : "";
  frame.style.left = floatingPosition ? `${floatingPosition.left}px` : "";
  frame.style.width = "";
  frame.style.height = "";
};

const isAnchorLayoutTransition = (event: TransitionEvent, anchor: HTMLElement | null): boolean => {
  if (!anchor || !(event.target instanceof Element)) return false;
  if (!event.target.contains(anchor)) return false;
  const prop = event.propertyName;
  return (
    prop === "margin" ||
    prop.startsWith("margin-") ||
    prop === "padding" ||
    prop.startsWith("padding-") ||
    prop === "width" ||
    prop === "max-width" ||
    prop === "min-width" ||
    prop === "height" ||
    prop === "max-height" ||
    prop === "min-height" ||
    prop === "transform" ||
    prop === "left" ||
    prop === "top" ||
    prop === "right" ||
    prop === "bottom"
  );
};

export function PersistentWatchPlayerHost() {
  const entry = usePersistentWatchPlayerStore((state) => state.entry);
  const position = usePersistentWatchPlayerStore((state) => state.position);
  const positionRef = useRef(position);
  positionRef.current = position;
  const setPosition = usePersistentWatchPlayerStore((state) => state.setPosition);
  const close = usePersistentWatchPlayerStore((state) => state.close);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const cinemaMode = useWatchLayoutStore((state) => state.cinemaMode);
  const webFullscreen = useWatchLayoutStore((state) => state.webFullscreen);
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const isMobile = useMobile();
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const [dragging, setDragging] = useState(false);
  const [outsideViewport, setOutsideViewport] = useState(false);
  const [landscapeWatch, setLandscapeWatch] = useState(false);
  const [floatingDismissed, setFloatingDismissed] = useState(false);
  const navigate = useNavigate();
  const watchPage = entry ? pathname === playerPagePath(entry.href) : false;
  const hiddenPage =
    pathname === "/shorts" || pathname === "/hide-everything" || pathname.startsWith("/embed/");

  useEffect(() => {
    const media = window.matchMedia(
      "(orientation: landscape) and (max-height: 500px) and (hover: none) and (pointer: coarse)",
    );
    const update = () => setLandscapeWatch(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const canFloat = !cinemaMode && !landscapeWatch;

  const syncFrame = useCallback(
    (commitState = true) => {
      const anchor = entry?.anchor;
      const frame = frameRef.current;
      if (!anchor || !watchPage) {
        if (frame) resetDirectFrameStyles(frame, positionRef.current);
        if (commitState) {
          setAnchorRect(null);
          setOutsideViewport(false);
        }
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const docTop = rect.top + window.scrollY;
      const docLeft = rect.left + window.scrollX;

      if (frame) {
        if ((!outsideViewport || !canFloat) && !webFullscreen) {
          frame.style.top = `${docTop}px`;
          frame.style.left = `${docLeft}px`;
          frame.style.width = `${rect.width}px`;
          frame.style.height = `${rect.height}px`;
        } else {
          resetDirectFrameStyles(frame, webFullscreen ? null : positionRef.current);
        }
      }

      setOutsideViewport((previous) => isPlayerOutsideViewport(rect.bottom, previous));

      if (commitState) {
        setAnchorRect((previous) =>
          previous &&
          previous.left === docLeft &&
          previous.top === docTop &&
          previous.width === rect.width &&
          previous.height === rect.height
            ? previous
            : { left: docLeft, top: docTop, width: rect.width, height: rect.height },
        );
      }
    },
    [entry?.anchor, outsideViewport, watchPage, webFullscreen, canFloat],
  );

  useLayoutEffect(() => {
    syncFrame(true);
  }, [syncFrame]);

  useEffect(() => {
    const handleSync = () => syncFrame(true);
    const observer = new ResizeObserver(handleSync);
    if (entry?.anchor) observer.observe(entry.anchor);

    const handleScroll = () => {
      const anchor = entry?.anchor;
      if (!anchor || !watchPage) return;
      const rect = anchor.getBoundingClientRect();
      const next = isPlayerOutsideViewport(rect.bottom, outsideViewport);
      if (next !== outsideViewport) {
        setOutsideViewport(next);
        if (!next) {
          syncFrame(true);
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    window.addEventListener("resize", handleSync);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleSync);
    };
  }, [syncFrame, entry?.anchor, outsideViewport, watchPage]);

  // Consolidated transition animation tracking loop without per-frame React state churn
  const animRafRef = useRef<number | null>(null);
  const startTransitionLoop = useCallback(() => {
    if (!watchPage || outsideViewport || webFullscreen) return;
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
    }
    const start = performance.now();
    const duration = 280;
    const tick = (now: number) => {
      if (now - start < duration) {
        const anchor = entry?.anchor;
        const frame = frameRef.current;
        if (anchor && frame) {
          const rect = anchor.getBoundingClientRect();
          const docTop = rect.top + window.scrollY;
          const docLeft = rect.left + window.scrollX;
          frame.style.top = `${docTop}px`;
          frame.style.left = `${docLeft}px`;
          frame.style.width = `${rect.width}px`;
          frame.style.height = `${rect.height}px`;
        }
        animRafRef.current = requestAnimationFrame(tick);
      } else {
        syncFrame(true);
        animRafRef.current = null;
      }
    };
    animRafRef.current = requestAnimationFrame(tick);
  }, [watchPage, outsideViewport, webFullscreen, entry?.anchor, syncFrame]);

  useEffect(() => {
    if (sidebarCollapsed !== undefined || cinemaMode !== undefined) {
      startTransitionLoop();
    }
    return () => {
      if (animRafRef.current !== null) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
    };
  }, [sidebarCollapsed, cinemaMode, startTransitionLoop]);

  useEffect(() => {
    const anchor = entry?.anchor;
    if (!watchPage || outsideViewport || webFullscreen || !anchor) return;
    const handleTransition = (event: TransitionEvent) => {
      if (isAnchorLayoutTransition(event, anchor)) {
        startTransitionLoop();
      }
    };
    const handleEnd = (event: TransitionEvent) => {
      if (isAnchorLayoutTransition(event, anchor)) {
        if (animRafRef.current !== null) {
          cancelAnimationFrame(animRafRef.current);
          animRafRef.current = null;
        }
        syncFrame(true);
      }
    };

    window.addEventListener("transitionrun", handleTransition);
    window.addEventListener("transitionend", handleEnd);
    return () => {
      if (animRafRef.current !== null) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      window.removeEventListener("transitionrun", handleTransition);
      window.removeEventListener("transitionend", handleEnd);
    };
  }, [watchPage, outsideViewport, webFullscreen, entry?.anchor, startTransitionLoop, syncFrame]);

  // The anchor keeps its size when the related column arrives after the player and the page switches from the
  // centred solo layout to the side layout, so the resize observer never sees it move.
  useEffect(() => {
    const anchor = entry?.anchor;
    const wrap = anchor?.parentElement;
    const container = wrap?.parentElement;
    if (!watchPage || webFullscreen || !anchor || !wrap || !container) return;
    const observer = new MutationObserver(startTransitionLoop);
    observer.observe(container, { attributes: true, attributeFilter: ["class"], childList: true });
    observer.observe(wrap, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [watchPage, webFullscreen, entry?.anchor, startTransitionLoop]);

  const floating = !watchPage || (canFloat && !webFullscreen && outsideViewport);

  useEffect(() => {
    if (!floating) setFloatingDismissed(false);
  }, [floating]);

  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      const drag = dragRef.current;
      const frame = frameRef.current;
      if (!drag || !frame || event.pointerId !== drag.pointerId) return;
      const rect = frame.getBoundingClientRect();
      setPosition(
        clampPosition(
          event.clientX - drag.offsetX,
          event.clientY - drag.offsetY,
          rect.width,
          rect.height,
        ),
      );
    },
    [setPosition],
  );

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
    setDragging(false);
  }, []);

  useEffect(() => {
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("blur", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("blur", handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  useEffect(() => {
    if (!position || !floating) return;
    const update = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const rect = frame.getBoundingClientRect();
      const clamped = clampPosition(position.left, position.top, rect.width, rect.height);
      if (clamped.left !== position.left || clamped.top !== position.top) setPosition(clamped);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [floating, position, setPosition]);

  if (!entry?.enabled || hiddenPage) return null;

  // A Twitch page keeps its chat field at the bottom of the phone screen, so its player floats under the navbar
  // instead; the top comes from CSS because the docked frame's direct styles clear an inline one.
  const floatUnderNavbar = floating && !position && isMobile && Boolean(entry.props.ownSkin);
  const style: React.CSSProperties =
    webFullscreen && watchPage
      ? {}
      : !floating && anchorRect
        ? {
            left: anchorRect.left,
            top: anchorRect.top,
            width: anchorRect.width,
            height: anchorRect.height,
          }
        : !floating
          ? {
              opacity: 0,
              pointerEvents: "none",
            }
          : position
            ? { left: position.left, top: position.top }
            : floatUnderNavbar
              ? { right: "1rem" }
              : {
                  right: "1rem",
                  bottom: `calc(${isMobile ? "4.5rem" : "1rem"} + env(safe-area-inset-bottom, 0px))`,
                };

  // On the watch page the stage still owns the player: closing the floating copy only pauses and hides it, and
  // scrolling back up docks it again.
  const closeFloating = () => {
    if (!watchPage) {
      close(entry.owner);
      return;
    }
    pausePlayerIn(frameRef.current);
    setFloatingDismissed(true);
  };

  const beginDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!floating || !frameRef.current || !event.isPrimary || event.button !== 0) return;
    const rect = frameRef.current.getBoundingClientRect();
    const next = position ?? clampPosition(rect.left, rect.top, rect.width, rect.height);
    setPosition(next);
    dragRef.current = {
      offsetX: event.clientX - next.left,
      offsetY: event.clientY - next.top,
      pointerId: event.pointerId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    event.preventDefault();
  };

  return (
    <div
      ref={frameRef}
      className={`typetype-persistent-player-frame overflow-hidden bg-black transition-[box-shadow,ring-width] duration-200 ${
        webFullscreen && watchPage
          ? "fixed inset-0 z-[60] rounded-none shadow-none ring-0"
          : floating
            ? "fixed z-30 rounded-xl shadow-2xl ring-1 ring-black/30"
            : "absolute z-10 rounded-xl shadow-none ring-0"
      }${floating && floatingDismissed ? " invisible" : ""}`}
      data-web-fullscreen={webFullscreen && watchPage ? "" : undefined}
      data-floating={floating ? "" : undefined}
      data-float-top={floatUnderNavbar ? "" : undefined}
      data-dragging={dragging ? "" : undefined}
      style={style}
    >
      {floating && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-9 items-start justify-between bg-gradient-to-b from-black/70 to-transparent px-1 pt-1">
          <button
            type="button"
            aria-label={m.ui_move_player()}
            title={m.ui_move_player()}
            className="pointer-events-auto flex h-10 w-10 touch-none cursor-grab items-center justify-center rounded text-white hover:opacity-80 active:cursor-grabbing"
            onPointerDown={beginDrag}
            onLostPointerCapture={handlePointerUp}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
          {!watchPage && (
            <button
              type="button"
              aria-label={m.ui_return_to_player()}
              title={m.ui_return_to_player()}
              className="pointer-events-auto ml-auto flex h-10 w-10 items-center justify-center rounded text-white hover:opacity-80"
              onClick={() => void navigate({ href: entry.href })}
            >
              <Maximize2 size={16} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label={m.ui_close_player()}
            title={m.ui_close_player()}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded text-white hover:opacity-80"
            onClick={closeFloating}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      <CompactPlayerContext.Provider value={floating}>
        <WatchStagePlayer key={entry.replayKey} {...entry.props} />
      </CompactPlayerContext.Provider>
    </div>
  );
}
