import { useCallback, useLayoutEffect, useRef } from "react";

export function useFlipList(orderKey: string) {
  const elements = useRef<Map<string, HTMLElement>>(new Map());
  const previous = useRef<Map<string, DOMRect>>(new Map());
  const measuredKey = useRef(orderKey);
  const lastKey = useRef(orderKey);

  const register = useCallback((key: string, element: HTMLElement | null) => {
    if (element) elements.current.set(key, element);
    else elements.current.delete(key);
  }, []);

  // The page still shows the old order while the new one renders: only then do the rows have to be measured. Doing it
  // on every mount made the browser lay the whole watch page out while the video was starting.
  if (measuredKey.current !== orderKey) {
    measuredKey.current = orderKey;
    previous.current = measure(elements.current);
  }

  useLayoutEffect(() => {
    if (lastKey.current === orderKey) return;
    lastKey.current = orderKey;
    for (const [key, rect] of measure(elements.current)) {
      const before = previous.current.get(key);
      const element = elements.current.get(key);
      if (!before || !element) continue;
      const deltaY = before.top - rect.top;
      if (Math.abs(deltaY) < 1) continue;
      element.style.transition = "none";
      element.style.transform = `translateY(${deltaY}px)`;
      requestAnimationFrame(() => {
        element.style.transition = "transform 0.4s cubic-bezier(0.2, 0, 0, 1)";
        element.style.transform = "";
      });
    }
  }, [orderKey]);

  return register;
}

function measure(elements: ReadonlyMap<string, HTMLElement>): Map<string, DOMRect> {
  return new Map(Array.from(elements, ([key, element]) => [key, element.getBoundingClientRect()]));
}
