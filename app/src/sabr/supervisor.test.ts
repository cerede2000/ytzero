import { expect, test } from "bun:test";
import { createSabrSessions } from "./sessions";
import {
  createSabrSupervisor, HEALTHY_RESET_MS, RESTART_MAX_MS, RESTART_MIN_MS, type SabrSpawnOptions, type SupervisorDeps,
} from "./supervisor";

type FakeChild = { name: string; pid: number; options: SabrSpawnOptions; signals: string[]; exit(): void };

function fake() {
  const spawned: FakeChild[] = [];
  const delays: number[] = [];
  const killed: number[] = [];
  const clock = { now: 0 };
  const deps: SupervisorDeps = {
    spawn: (command, options) => {
      const name = command[0] === "Xvfb" ? "display" : command[0]!.endsWith("sabr-engine") ? "engine" : "token";
      let exit = () => {};
      const exited = new Promise<void>((resolve) => { exit = resolve; });
      const child: FakeChild = { name, pid: 100 + spawned.length, options, signals: [], exit };
      spawned.push(child);
      return { pid: child.pid, exited, kill: (signal) => { child.signals.push(String(signal)); exit(); } };
    },
    now: () => clock.now,
    // Backoff waits are recorded; every wait yields to the event loop at once.
    sleep: (ms) => { if (ms >= RESTART_MIN_MS) delays.push(ms); return new Promise((resolve) => setTimeout(resolve, 0)); },
    exists: () => true,
    remove: () => {},
    healthy: async () => true,
    killLeftovers: (pid) => { killed.push(pid); },
  };
  const named = (name: string) => spawned.filter((child) => child.name === name);
  return { deps, spawned, delays, killed, clock, named };
}

async function until(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !condition(); i++) await new Promise((resolve) => setTimeout(resolve, 1));
  if (!condition()) throw new Error("condition never met");
}

const ENV = { SABR_ENABLED: "1", SABR_HOME: "/sabr", PATH: "/bin", SECRET_TOKEN: "do-not-pass" };

test("disabled means no process at all", async () => {
  for (const [env, exists] of [[{ SABR_HOME: "/sabr" }, true], [{ SABR_ENABLED: "0" }, true], [ENV, false]] as const) {
    const world = fake();
    world.deps.exists = () => exists;
    const supervisor = createSabrSupervisor(env, world.deps);
    supervisor.start();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(world.spawned).toHaveLength(0);
    expect(supervisor.state()).toBe("off");
    await supervisor.stop();
  }
});

test("starts in dependency order with an environment free of the server's secrets", async () => {
  const world = fake();
  let tokenHealthy = false;
  world.deps.healthy = async (url) => url.endsWith("/healthz") || tokenHealthy;
  const supervisor = createSabrSupervisor(ENV, world.deps);
  supervisor.start();
  await until(() => world.spawned.length === 2);
  await new Promise((resolve) => setTimeout(resolve, 5));
  expect(world.spawned.map((child) => child.name)).toEqual(["display", "token"]);
  expect(supervisor.state()).toBe("starting");
  tokenHealthy = true;
  await until(() => supervisor.state() === "up");
  expect(world.spawned.map((child) => child.name)).toEqual(["display", "token", "engine"]);
  for (const child of world.spawned) expect(child.options.env.SECRET_TOKEN).toBeUndefined();
  expect(world.named("token")[0]!.options.detached).toBe(true);
  await supervisor.stop();
  for (const child of world.spawned) expect(child.signals).toEqual(["SIGTERM"]);
});

test("restarts a dead process alone, backing off up to five minutes and starting over once healthy", async () => {
  const world = fake();
  const supervisor = createSabrSupervisor(ENV, world.deps);
  supervisor.start();
  await until(() => supervisor.state() === "up");
  const die = async () => {
    const count = world.named("token").length;
    world.named("token").at(-1)!.exit();
    await until(() => world.named("token").length === count + 1 && supervisor.state() === "up");
  };
  for (let i = 0; i < 11; i++) await die();
  expect(world.delays.slice(0, 4)).toEqual([1_000, 2_000, 4_000, 8_000]);
  expect(world.delays.at(-1)).toBe(RESTART_MAX_MS);
  expect(world.named("engine")).toHaveLength(1);
  expect(world.named("display")).toHaveLength(1);
  // The leftovers of each dead token service are cleared before the next one.
  expect(world.killed).toEqual(world.named("token").slice(0, -1).map((child) => child.pid));
  world.clock.now += HEALTHY_RESET_MS;
  await die();
  expect(world.delays.at(-1)).toBe(RESTART_MIN_MS);
  await supervisor.stop();
});

test("a process that ignores SIGTERM is killed", async () => {
  const world = fake();
  const spawn = world.deps.spawn;
  const signals: string[] = [];
  world.deps.spawn = (command, options) => ({ ...spawn(command, options), kill: (signal) => { signals.push(String(signal)); } });
  const supervisor = createSabrSupervisor(ENV, world.deps);
  supervisor.start();
  await until(() => supervisor.state() === "up");
  await supervisor.stop();
  expect(signals.filter((signal) => signal === "SIGKILL")).toHaveLength(3);
});

test("a playback session belongs to the profile that opened it until it goes idle", () => {
  let now = 0;
  const sessions = createSabrSessions(() => now);
  sessions.bind("a", 1);
  expect(sessions.owns("a", 1)).toBe(true);
  expect(sessions.owns("a", 2)).toBe(false);
  now += 12 * 60 * 60_000;
  expect(sessions.owns("a", 1)).toBe(false);
  for (let i = 0; i < 1_001; i++) sessions.bind(`s${i}`, 1);
  expect(sessions.owns("s0", 1)).toBe(false);
  expect(sessions.owns("s1000", 1)).toBe(true);
});
