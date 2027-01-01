type RecoveryRef = {
  current: boolean;
};

export function claimAutomaticSabrRecovery(recoveryRef: RecoveryRef): boolean {
  if (recoveryRef.current) return false;
  recoveryRef.current = true;
  return true;
}

export function resetAutomaticSabrRecovery(recoveryRef: RecoveryRef): void {
  recoveryRef.current = false;
}

const LIVE_RETRY_EVERY_MS = 5 * 60 * 1000;

// Playing again hands the automatic retry back, so a live YouTube keeps refusing over SABR would restart for ever:
// a second failure this close to the first one sends it to HLS instead.
export function claimLiveSabrRetry(lastRetryAt: { current: number | null }, now: number): boolean {
  if (lastRetryAt.current !== null && now - lastRetryAt.current < LIVE_RETRY_EVERY_MS) return false;
  lastRetryAt.current = now;
  return true;
}
