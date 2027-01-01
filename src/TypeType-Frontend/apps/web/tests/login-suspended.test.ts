import { afterEach, expect, mock, test } from "bun:test";
import { isAccountSuspended, loginAuth } from "../src/lib/api-auth";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function refusal(status: number, error: string): Promise<unknown> {
  globalThis.fetch = mock(async () =>
    Response.json({ error }, { status }),
  ) as unknown as typeof fetch;
  return loginAuth({ identifier: "someone", password: "password" }).catch((cause) => cause);
}

test("a suspended account is told apart from wrong credentials", async () => {
  expect(isAccountSuspended(await refusal(403, "Account suspended"))).toBe(true);
  expect(isAccountSuspended(await refusal(401, "Invalid credentials"))).toBe(false);
  expect(isAccountSuspended(await refusal(403, "Local login is disabled"))).toBe(false);
});
