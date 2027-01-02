let prefetchAbort: AbortController | null = null;

export function prefetchSabrOptions(videoId: string): void {
  prefetchAbort?.abort();
  prefetchAbort = new AbortController();
  const { signal } = prefetchAbort;
  void import("./sabrRuntime").then(({ cachedFetchOptions }) =>
    cachedFetchOptions(videoId, signal),
  ).catch(() => {});
}

export function cancelSabrPrefetch(): void {
  prefetchAbort?.abort();
  prefetchAbort = null;
}
