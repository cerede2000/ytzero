let prefetchAbort: AbortController | null = null;

export function prefetchSabrOptions(videoId: string): void {
  prefetchAbort?.abort();
  prefetchAbort = new AbortController();
  void import("./sabrRuntime").then(({ cachedFetchOptions }) =>
    cachedFetchOptions(videoId, prefetchAbort!.signal),
  ).catch(() => {});
}

export function cancelSabrPrefetch(): void {
  prefetchAbort?.abort();
  prefetchAbort = null;
}
