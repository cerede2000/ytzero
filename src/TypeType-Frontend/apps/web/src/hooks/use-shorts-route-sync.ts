import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { resolveShortsRouteTarget, shortsRouteKey } from "../lib/shorts-route";
import type { VideoStream } from "../types/stream";

type Params = {
  // The Short in the address, and the one to show for it: they differ once the first is hidden.
  address: string | undefined;
  targetUrl: string | undefined;
  shorts: VideoStream[];
  index: number;
  settled: boolean;
  moveTo: (target: number) => void;
};

export function useShortsRouteSync({ address, targetUrl, shorts, index, settled, moveTo }: Params) {
  const navigate = useNavigate({ from: "/shorts" });
  const syncedTargetRef = useRef<string | null>(null);
  const routeMovePendingRef = useRef<string | null>(null);

  useEffect(() => {
    const target = resolveShortsRouteTarget(targetUrl);
    if (!target) return;
    if (syncedTargetRef.current === target.publicParam) return;
    const targetIndex = shorts.findIndex(
      (short) => shortsRouteKey(short.id) === target.publicParam,
    );
    if (targetIndex < 0) return;
    syncedTargetRef.current = target.publicParam;
    routeMovePendingRef.current = target.publicParam;
    if (targetIndex !== index) moveTo(targetIndex);
  }, [targetUrl, shorts, index, moveTo]);

  useEffect(() => {
    if (targetUrl) return;
    syncedTargetRef.current = null;
    routeMovePendingRef.current = null;
  }, [targetUrl]);

  useEffect(() => {
    const active = shorts[index];
    if (!active || !settled) return;
    const activeParam = shortsRouteKey(active.id);
    const pendingTarget = routeMovePendingRef.current;
    if (pendingTarget && pendingTarget !== activeParam) return;
    routeMovePendingRef.current = null;
    const targetParam = resolveShortsRouteTarget(address)?.publicParam;
    if (targetParam === activeParam) return;
    void navigate({ search: { v: activeParam }, replace: true });
  }, [shorts, index, settled, navigate, address]);
}
