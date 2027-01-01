import { type RefObject, useCallback, useEffect, useState } from "react";

const READY_TIMEOUT_MS = 90_000;

type GameMessage = { source: string; type: string };

function isGameMessage(data: unknown): data is GameMessage {
  if (typeof data !== "object" || data === null) return false;
  return "source" in data && "type" in data && data.source === "noel";
}

export function useXmasFrame(
  frameRef: RefObject<HTMLIFrameElement | null>,
  enabled: boolean,
  onOver: () => void,
): { ready: boolean; failed: boolean; fail: () => void } {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow || !isGameMessage(event.data)) return;
      if (event.data.type === "ready") setReady(true);
      if (event.data.type === "over") onOver();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameRef, onOver]);

  useEffect(() => {
    if (!enabled || ready) return;
    const timer = window.setTimeout(() => setFailed(true), READY_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, ready]);

  return { ready, failed: failed && !ready, fail };
}
