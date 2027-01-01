import { type PointerEvent, useRef } from "react";

const CLOSE_DISTANCE = 90;
const CLOSE_SPEED = 0.5;

// The header of a bottom sheet follows the finger down; far or fast enough closes it, otherwise it slides back.
export function useSheetDrag(sheet: () => HTMLElement | null, onClose: () => void) {
  const start = useRef<{ y: number; at: number } | null>(null);
  const place = (distance: number | null) => {
    const element = sheet();
    if (!element) return;
    element.style.transition = distance === null ? "" : "none";
    element.style.transform = distance === null ? "" : `translateY(${distance}px)`;
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "mouse") return;
      if (event.target instanceof Element && event.target.closest("button")) return;
      start.current = { y: event.clientY, at: event.timeStamp };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (start.current) place(Math.max(0, event.clientY - start.current.y));
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (!start.current) return;
      const distance = event.clientY - start.current.y;
      const speed = distance / Math.max(1, event.timeStamp - start.current.at);
      start.current = null;
      place(null);
      if (distance > CLOSE_DISTANCE || (distance > 20 && speed > CLOSE_SPEED)) onClose();
    },
    onPointerCancel: () => {
      start.current = null;
      place(null);
    },
  };
}
