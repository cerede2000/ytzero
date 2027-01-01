const NEXT_TASK_MS = 50;

/** Runs a task once the page has a free moment, after longestWaitMs at most. Safari has no such signal: it waits a little. */
export function whenIdle(task: () => void, longestWaitMs: number): () => void {
  if (typeof globalThis.requestIdleCallback !== "function") {
    const timer = setTimeout(task, NEXT_TASK_MS);
    return () => clearTimeout(timer);
  }
  const id = requestIdleCallback(task, { timeout: longestWaitMs });
  return () => cancelIdleCallback(id);
}
