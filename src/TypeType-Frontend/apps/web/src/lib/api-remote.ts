import { ApiError } from "./api";
import { authed } from "./authed";
import { API_BASE as BASE } from "./env";
import { readEventStream } from "./event-stream";

export type RemoteTv = {
  deviceId: string;
  name: string;
  /** `standby` when the app is closed: a video sent to this TV opens it. */
  screen?: string;
  video?: { url: string; title: string } | null;
  positionMs?: number;
  durationMs?: number;
  playing?: boolean;
};

export type TvCommand =
  | { kind: "play" | "pause" }
  | { kind: "seek"; positionMs: number }
  | { kind: "skip"; skipMs: number };

/** The TVs of this account a video can go to. A server without the remote has none. */
export async function fetchTvs(signal?: AbortSignal): Promise<RemoteTv[]> {
  const res = await authed(`${BASE}/remote/devices`, { signal }, { silentStatuses: [404] });
  if (res.status === 404) return [];
  if (!res.ok) throw new ApiError("TV list failed", res.status);
  return (await res.json()) as RemoteTv[];
}

export function playOnTv(deviceId: string, url: string, positionMs?: number): Promise<void> {
  return send(deviceId, { kind: "open", url, positionMs });
}

export function commandTv(deviceId: string, command: TvCommand): Promise<void> {
  return send(deviceId, command);
}

/** Calls back with every state of the TV, and returns once it left. */
export async function followTv(
  deviceId: string,
  onState: (tv: RemoteTv) => void,
  signal: AbortSignal,
): Promise<void> {
  const url = `${BASE}/remote/devices/${encodeURIComponent(deviceId)}/events`;
  await readEventStream(
    url,
    (data) => {
      const tv = JSON.parse(data) as Partial<RemoteTv>;
      // The event that says the TV left carries no state.
      if (tv.deviceId) onState(tv as RemoteTv);
    },
    signal,
  );
}

async function send(
  deviceId: string,
  command: TvCommand | { kind: "open"; url: string; positionMs?: number },
): Promise<void> {
  const res = await authed(
    `${BASE}/remote/devices/${encodeURIComponent(deviceId)}/commands`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
    },
    { silentStatuses: [404] },
  );
  if (!res.ok) throw new ApiError("TV did not take the command", res.status);
}
