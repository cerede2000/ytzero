import { ApiError } from "./api";
import { authed } from "./authed";
import { API_BASE as BASE } from "./env";

export type AccountDeleteConfirmation = { currentPassword: string } | { email: string };

async function expectDeleted(res: Response, fallback: string): Promise<void> {
  if (res.status === 204) return;
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  throw new ApiError(typeof body?.error === "string" ? body.error : fallback, res.status);
}

export async function deleteOwnAccount(confirmation: AccountDeleteConfirmation): Promise<void> {
  const res = await authed(
    `${BASE}/account`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(confirmation),
    },
    { silentStatuses: [403] },
  );
  await expectDeleted(res, "Unable to delete account");
}

export async function deleteUserAccount(id: string): Promise<void> {
  const res = await authed(`${BASE}/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });
  await expectDeleted(res, "Unable to delete user");
}
