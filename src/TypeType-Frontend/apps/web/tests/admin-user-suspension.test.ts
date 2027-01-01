import { afterEach, expect, test } from "bun:test";
import { setUserSuspended } from "../src/lib/api-admin";
import { useAuthStore } from "../src/stores/auth-store";

const realFetch = globalThis.fetch;
const realToken = useAuthStore.getState().token;

afterEach(() => {
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: realToken });
});

test("suspending asks for a suspension, reactivating lifts it", async () => {
  const asked: string[] = [];
  useAuthStore.setState({ token: "lab" });
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    asked.push(
      `${init?.method} ${new URL(String(url), "http://lab").pathname.split("/admin/")[1]}`,
    );
    return Promise.resolve(new Response(null, { status: 204 }));
  }) as typeof fetch;
  await setUserSuspended("u1", true);
  await setUserSuspended("u1", false);
  expect(asked).toEqual(["POST users/u1/suspend", "DELETE users/u1/suspend"]);
});
