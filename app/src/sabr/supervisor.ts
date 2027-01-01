import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { log } from "../logger";
import { killLeftoverBrowsers } from "./browsers";
import { sabrConfig } from "./config";

// Runs the three processes SABR playback needs beside the server: a display, the token service with its browser and
// the engine. A dead one is started again alone, so the others keep their state, and none is ever restarted to get
// another YouTube session.

export const RESTART_MIN_MS = 1_000;
export const RESTART_MAX_MS = 5 * 60_000;
export const HEALTHY_RESET_MS = 10 * 60_000;
const READY_TIMEOUT_MS = 60_000;
const POLL_MS = 200;
const STOP_GRACE_MS = 4_000;
const DISPLAY_NUMBER = 99;
const DISPLAY_SOCKET = `/tmp/.X11-unix/X${DISPLAY_NUMBER}`;

export type SabrChild = { pid: number; exited: Promise<unknown>; kill(signal?: NodeJS.Signals): void };
export type SabrSpawnOptions = { cwd?: string; env: Record<string, string>; detached: boolean };
export type SupervisorState = "off" | "starting" | "up" | "down";

export type SupervisorDeps = {
  spawn(command: string[], options: SabrSpawnOptions): SabrChild;
  now(): number;
  sleep(ms: number): Promise<void>;
  exists(path: string): boolean;
  remove(path: string): void;
  healthy(url: string): Promise<boolean>;
  killLeftovers(tokenPid: number, browsersPath: string): void;
};

type Service = {
  name: "display" | "token" | "engine";
  command: string[];
  options: SabrSpawnOptions;
  needs?: Service;
  prepare?: (previousPid: number | undefined) => void;
  probe: () => boolean | Promise<boolean>;
  child?: SabrChild;
  lastPid?: number;
  ready: boolean;
  waiting: boolean;
};

const systemDeps: SupervisorDeps = {
  spawn: (command, options) => Bun.spawn(command, { ...options, stdin: "ignore", stdout: "inherit", stderr: "inherit" }),
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref?.(); }),
  exists: existsSync,
  remove: (path) => rmSync(path, { force: true }),
  healthy: async (url) => {
    try {
      return (await fetch(url, { signal: AbortSignal.timeout(2_000) })).ok;
    } catch {
      return false;
    }
  },
  killLeftovers: killLeftoverBrowsers,
};

export function createSabrSupervisor(
  env: Record<string, string | undefined> = process.env,
  deps: SupervisorDeps = systemDeps,
) {
  const config = sabrConfig(env);
  const browsersPath = join(config.home, "browsers");
  let services: Service[] = [];
  let stopping = false;
  let release = () => {};
  const stopped = new Promise<void>((resolve) => { release = resolve; });

  const enabled = () => config.requested && deps.exists(config.engineBinary);

  // The children get what they need and none of the server's secrets.
  function childEnv(extra: Record<string, string>): Record<string, string> {
    return {
      PATH: env.PATH || "/usr/local/bin:/usr/bin:/bin",
      HOME: env.HOME || "/tmp",
      LANG: env.LANG || "C.UTF-8",
      ...(env.TZ ? { TZ: env.TZ } : {}),
      ...extra,
    };
  }

  function defineServices(): Service[] {
    const display: Service = {
      name: "display",
      command: ["Xvfb", `:${DISPLAY_NUMBER}`, "-screen", "0", "1920x1080x24", "-nolisten", "tcp", "-ac"],
      options: { env: childEnv({}), detached: false },
      prepare: () => {
        deps.remove(`/tmp/.X${DISPLAY_NUMBER}-lock`);
        deps.remove(DISPLAY_SOCKET);
      },
      probe: () => deps.exists(DISPLAY_SOCKET),
      ready: false,
      waiting: false,
    };
    const token: Service = {
      name: "token",
      command: [process.execPath, join(config.home, "token/dist/index.js")],
      options: {
        cwd: join(config.home, "token"),
        env: childEnv({
          NODE_ENV: "production",
          DISPLAY: `:${DISPLAY_NUMBER}`,
          TOKEN_PORT: String(config.tokenPort),
          PLAYWRIGHT_BROWSERS_PATH: browsersPath,
          YOUTUBE_REMOTE_LOGIN_HEADLESS: "false",
          YOUTUBE_REMOTE_LOGIN_DISABLE_AUTOMATION_CONTROLLED: "true",
        }),
        detached: true,
      },
      needs: display,
      prepare: (previousPid) => {
        if (previousPid !== undefined) deps.killLeftovers(previousPid, browsersPath);
      },
      probe: () => deps.healthy(`http://127.0.0.1:${config.tokenPort}/health`),
      ready: false,
      waiting: false,
    };
    const engine: Service = {
      name: "engine",
      command: [config.engineBinary],
      options: {
        env: childEnv({
          SABR_ENGINE_PORT: String(config.enginePort),
          TOKEN_URL: `http://127.0.0.1:${config.tokenPort}`,
          ...(env.SABR_SESSION_BYTE_BUDGET_MB ? { SABR_SESSION_BYTE_BUDGET_MB: env.SABR_SESSION_BYTE_BUDGET_MB } : {}),
        }),
        detached: false,
      },
      needs: token,
      probe: () => deps.healthy(`http://127.0.0.1:${config.enginePort}/healthz`),
      ready: false,
      waiting: false,
    };
    return [display, token, engine];
  }

  /** Runs one process to its end and returns how long it had been ready. */
  async function runOnce(service: Service): Promise<number> {
    let readyAt: number | undefined;
    try {
      service.prepare?.(service.lastPid);
      const child = deps.spawn(service.command, service.options);
      service.child = child;
      service.lastPid = child.pid;
      let gone = false;
      const exited = child.exited.catch(() => undefined).then(() => { gone = true; });
      const deadline = deps.now() + READY_TIMEOUT_MS;
      while (!gone && !stopping) {
        if (await service.probe()) {
          if (gone) break;
          service.ready = true;
          readyAt = deps.now();
          log.info("sabr.process_ready", { process: service.name });
          break;
        }
        if (deps.now() >= deadline) {
          log.warn("sabr.process_not_ready", { process: service.name });
          child.kill("SIGKILL");
          break;
        }
        await Promise.race([deps.sleep(POLL_MS), exited]);
      }
      await exited;
    } catch (error) {
      log.warn("sabr.process_failed", { process: service.name, error: error instanceof Error ? error.message : String(error) });
    }
    service.ready = false;
    service.child = undefined;
    return readyAt === undefined ? 0 : deps.now() - readyAt;
  }

  async function supervise(service: Service): Promise<void> {
    let delay = RESTART_MIN_MS;
    while (!stopping) {
      while (service.needs && !service.needs.ready && !stopping) await deps.sleep(POLL_MS);
      if (stopping) return;
      service.waiting = false;
      const healthyFor = await runOnce(service);
      if (stopping) return;
      if (healthyFor >= HEALTHY_RESET_MS) delay = RESTART_MIN_MS;
      log.warn("sabr.process_exited", { process: service.name, restartMs: delay });
      service.waiting = true;
      await Promise.race([deps.sleep(delay), stopped]);
      delay = Math.min(delay * 2, RESTART_MAX_MS);
    }
  }

  function start(): void {
    if (services.length || stopping) return;
    if (!enabled()) {
      if (config.requested) log.warn("sabr.engine_missing", { path: config.engineBinary });
      return;
    }
    services = defineServices();
    for (const service of services) void supervise(service);
  }

  async function stop(): Promise<void> {
    stopping = true;
    release();
    const running = services.flatMap((service) => service.child ? [service.child] : []);
    if (!running.length) return;
    for (const child of running) child.kill("SIGTERM");
    let left = running.length;
    const ended = Promise.all(running.map((child) => child.exited.catch(() => undefined).then(() => { left--; })));
    await Promise.race([ended, deps.sleep(STOP_GRACE_MS)]);
    if (left) for (const child of running) child.kill("SIGKILL");
    const tokenPid = services.find((service) => service.name === "token")?.lastPid;
    if (tokenPid !== undefined) deps.killLeftovers(tokenPid, browsersPath);
  }

  function state(): SupervisorState {
    if (!enabled()) return "off";
    const needed = services.filter((service) => service.name !== "display");
    if (needed.length && needed.every((service) => service.ready)) return "up";
    return services.some((service) => service.waiting) ? "down" : "starting";
  }

  return { enabled, start, stop, state };
}

export type SabrSupervisor = ReturnType<typeof createSabrSupervisor>;

export const sabrSupervisor = createSabrSupervisor();
