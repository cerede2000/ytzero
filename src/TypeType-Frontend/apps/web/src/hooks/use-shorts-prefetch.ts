import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { shortsPrefetchQueries, shortsPrepareQuery } from "../lib/shorts-prefetch";

// The Short on screen starts first.
const PREPARE_AFTER_MS = 500;

function savesData(): boolean {
  if (typeof navigator === "undefined" || !("connection" in navigator)) return false;
  const { connection } = navigator;
  return (
    typeof connection === "object" &&
    connection !== null &&
    "saveData" in connection &&
    connection.saveData === true
  );
}

export function useShortsPrefetch(
  shortIds: string[],
  index: number,
  useAuthenticatedStream: boolean,
  enabled: boolean,
): void {
  const queryClient = useQueryClient();
  const next = shortIds[index + 1];

  useEffect(() => {
    if (!enabled || savesData()) return;
    for (const options of shortsPrefetchQueries(shortIds, index, useAuthenticatedStream)) {
      void queryClient.prefetchQuery(options).catch(() => undefined);
    }
  }, [enabled, index, queryClient, shortIds, useAuthenticatedStream]);

  useEffect(() => {
    const options = enabled && !savesData() && shortsPrepareQuery(next, useAuthenticatedStream);
    if (!options) return;
    const timer = setTimeout(() => {
      void queryClient.prefetchQuery(options).catch(() => undefined);
    }, PREPARE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [enabled, next, queryClient, useAuthenticatedStream]);
}
