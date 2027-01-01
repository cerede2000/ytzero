import { useCallback, useRef, useState } from "react";
import { normalizeHoldPlaybackSpeed } from "../lib/playback-speed";
import { usePlayerEngine } from "../lib/player-engine";
import { HOLD_FAST_FORWARD_ATTRIBUTE } from "../lib/sabr-playback-rate-preference";
import { useCurrentSettings } from "./use-current-settings";

const HOLD_DELAY_MS = 180;

type HoldFastForward = {
  holding: boolean;
  rate: number;
  isActive: () => boolean;
  start: (delayMs?: number) => void;
  setRate: (rate: number) => void;
  restore: (updateIndicator?: boolean) => void;
};

export function useHoldFastForward(): HoldFastForward {
  const engine = usePlayerEngine();
  const { settings } = useCurrentSettings();
  const [holding, setHolding] = useState(false);
  const [rate, setRateState] = useState(2);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const startedPausedRef = useRef(false);
  const restoreRateRef = useRef(1);
  const holdSpeedRef = useRef(2);

  holdSpeedRef.current = normalizeHoldPlaybackSpeed(settings.holdPlaybackSpeed);

  const clear = useCallback(() => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const start = useCallback(
    (delayMs = HOLD_DELAY_MS) => {
      if (timerRef.current !== null || activeRef.current) return;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        activeRef.current = true;
        setHolding(true);
        engine.element()?.toggleAttribute(HOLD_FAST_FORWARD_ATTRIBUTE, true);
        startedPausedRef.current = engine.paused();
        restoreRateRef.current = engine.playbackRate();
        setRateState(holdSpeedRef.current);
        engine.setPlaybackRate(holdSpeedRef.current);
        if (startedPausedRef.current) engine.play();
      }, delayMs);
    },
    [engine],
  );

  const restore = useCallback(
    (updateIndicator = true) => {
      clear();
      if (!activeRef.current) return;
      activeRef.current = false;
      if (updateIndicator) setHolding(false);
      engine.setPlaybackRate(restoreRateRef.current);
      engine.element()?.toggleAttribute(HOLD_FAST_FORWARD_ATTRIBUTE, false);
      if (startedPausedRef.current) engine.pause();
      startedPausedRef.current = false;
    },
    [clear, engine],
  );

  const setRate = useCallback(
    (next: number) => {
      if (!activeRef.current) return;
      setRateState(next);
      engine.setPlaybackRate(next);
    },
    [engine],
  );

  const isActive = useCallback(() => activeRef.current, []);

  return { holding, rate, isActive, start, setRate, restore };
}
