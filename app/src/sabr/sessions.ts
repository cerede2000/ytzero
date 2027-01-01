const IDLE_MS = 12 * 60 * 60_000;
const MAX_SESSIONS = 1_000;

/** Which profile opened each playback session: the engine itself knows no profile. */
export function createSabrSessions(now: () => number = Date.now) {
  // Kept in order of last use, oldest first.
  const sessions = new Map<string, { userId: number; usedAt: number }>();

  function bind(sessionId: string, userId: number): void {
    sessions.delete(sessionId);
    sessions.set(sessionId, { userId, usedAt: now() });
    for (const [id, session] of sessions) {
      if (sessions.size <= MAX_SESSIONS && now() - session.usedAt < IDLE_MS) break;
      sessions.delete(id);
    }
  }

  function owns(sessionId: string, userId: number): boolean {
    const session = sessions.get(sessionId);
    if (!session || session.userId !== userId || now() - session.usedAt >= IDLE_MS) return false;
    bind(sessionId, userId);
    return true;
  }

  return { bind, owns, forget: (sessionId: string) => { sessions.delete(sessionId); } };
}
