import { sabrConfig } from "./config";

export type SabrEngineState = "starting" | "ready" | "refused" | "down";

export type SabrRequest = {
  method?: string;
  headers?: Record<string, string>;
  body?: Uint8Array<ArrayBuffer>;
  signal?: AbortSignal;
  /** Bounds the wait for the answer's headers only: a media body may keep arriving for much longer. */
  timeoutMs?: number;
};

export function createSabrClient(port: number, fetcher: typeof fetch = fetch) {
  const base = `http://127.0.0.1:${port}`;

  async function request(path: string, { signal, timeoutMs = 30_000, ...init }: SabrRequest = {}): Promise<Response> {
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(new DOMException("SABR engine timed out", "TimeoutError")), timeoutMs);
    try {
      return await fetcher(base + path, {
        ...init,
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function state(): Promise<SabrEngineState> {
    try {
      const response = await request("/api/status", { timeoutMs: 3_000 });
      const body = await response.json() as { state?: unknown };
      return body.state === "starting" || body.state === "ready" || body.state === "refused" ? body.state : "down";
    } catch {
      return "down";
    }
  }

  return { request, state };
}

export type SabrClient = ReturnType<typeof createSabrClient>;

export const sabrClient = createSabrClient(sabrConfig(process.env).enginePort);
