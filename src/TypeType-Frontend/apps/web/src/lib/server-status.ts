export type YoutubeAccess = "ok" | "recovering" | "blocked";

type ServerNoticeKind = "restart" | "update" | "maintenance";

export type ServerNotice = {
  kind: ServerNoticeKind;
  message: string | null;
  resumeInSeconds: number | null;
  issuedAt: number;
};

export type ServerHello = {
  bootId: string;
  notice: ServerNotice | null;
  youtube?: YoutubeAccess;
};

export type ServerPhase = "online" | "restarting" | "unreachable";

export type ServerStatus = {
  connected: boolean;
  phase: ServerPhase;
  notice: ServerNotice | null;
  bootId: string | null;
  resumes: number;
  resumedAt: number | null;
  youtube: YoutubeAccess;
};

export const INITIAL_SERVER_STATUS: ServerStatus = {
  connected: true,
  phase: "online",
  notice: null,
  bootId: null,
  resumes: 0,
  resumedAt: null,
  youtube: "ok",
};

const KINDS = new Set<string>(["restart", "update", "maintenance"]);

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

export function parseYoutubeAccess(value: unknown): YoutubeAccess | null {
  return value === "ok" || value === "recovering" || value === "blocked" ? value : null;
}

export function parseServerNotice(value: unknown): ServerNotice | null {
  const raw = record(value);
  if (!raw || typeof raw.kind !== "string" || !KINDS.has(raw.kind)) return null;
  return {
    kind: raw.kind as ServerNoticeKind,
    message: typeof raw.message === "string" && raw.message.trim() ? raw.message.trim() : null,
    resumeInSeconds: typeof raw.resumeInSeconds === "number" ? raw.resumeInSeconds : null,
    issuedAt: typeof raw.issuedAt === "number" ? raw.issuedAt : 0,
  };
}

export function parseServerHello(value: unknown): ServerHello | null {
  const raw = record(value);
  if (!raw || typeof raw.bootId !== "string" || !raw.bootId) return null;
  const youtube = parseYoutubeAccess(raw.youtube) ?? "ok";
  return { bootId: raw.bootId, notice: parseServerNotice(raw.notice), youtube };
}

export function isServerAvailable(status: ServerStatus): boolean {
  return status.connected && status.phase === "online";
}

export function serverGreeted(
  status: ServerStatus,
  hello: ServerHello,
  now = Date.now(),
): ServerStatus {
  const restarting = hello.notice?.kind === "restart";
  const recovered =
    status.phase !== "online" || (status.bootId !== null && status.bootId !== hello.bootId);
  const resumed = !restarting && recovered;
  return {
    connected: true,
    bootId: hello.bootId,
    notice: hello.notice,
    phase: restarting ? "restarting" : "online",
    resumes: resumed ? status.resumes + 1 : status.resumes,
    resumedAt: resumed ? now : status.resumedAt,
    youtube: hello.youtube ?? "ok",
  };
}

export function youtubeChanged(status: ServerStatus, youtube: YoutubeAccess): ServerStatus {
  return status.youtube === youtube ? status : { ...status, youtube };
}

export function serverAnnounced(status: ServerStatus, notice: ServerNotice): ServerStatus {
  return { ...status, notice, phase: notice.kind === "restart" ? "restarting" : status.phase };
}

export function serverNoticeCleared(status: ServerStatus): ServerStatus {
  return { ...status, notice: null };
}

export function serverLost(status: ServerStatus): ServerStatus {
  return status.connected ? { ...status, connected: false } : status;
}

export function serverLossConfirmed(status: ServerStatus): ServerStatus {
  if (status.connected || status.phase !== "online") return status;
  return { ...status, phase: "unreachable" };
}

// The event stream answered but no hello came through: a proxy that buffers the stream holds it back. Every other
// request reaches the server, so the loss is over, and players that failed on it get their resume.
export function serverReached(status: ServerStatus, now = Date.now()): ServerStatus {
  if (status.connected) return status;
  const wasUnreachable = status.phase === "unreachable";
  return {
    ...status,
    connected: true,
    phase: wasUnreachable ? "online" : status.phase,
    resumes: wasUnreachable ? status.resumes + 1 : status.resumes,
    resumedAt: wasUnreachable ? now : status.resumedAt,
  };
}
