type MediaScope = { ManagedMediaSource?: typeof MediaSource; MediaSource?: typeof MediaSource };

/** What `isMseTypeSupported` of the player answers, without loading the player on every page. */
export function isMediaTypeSupported(mime: string): boolean {
  const scope = globalThis as MediaScope;
  return (scope.ManagedMediaSource ?? scope.MediaSource)?.isTypeSupported(mime) === true;
}
