import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useAccountIdentity } from "../hooks/use-account-identity";
import { ApiError } from "../lib/api";
import { deleteOwnAccount } from "../lib/api-account-delete";
import { m } from "../paraglide/messages.js";
import { useAuthStore } from "../stores/auth-store";
import { ConfirmModal } from "./confirm-modal";

type Props = {
  enabled: boolean;
  onMessage: (message: string) => void;
};

function failureMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403)
    return m.account_delete_wrong_confirmation();
  if (error instanceof ApiError && error.status === 409) return m.account_delete_last_admin();
  return m.account_delete_failed();
}

export function AccountDeleteSettings({ enabled, onMessage }: Props) {
  const { query } = useAccountIdentity(enabled);
  const navigate = useNavigate();
  const [secret, setSecret] = useState("");
  const [confirming, setConfirming] = useState(false);
  const managed = query.data?.managedByOidc ?? false;
  const remove = useMutation({
    mutationFn: () =>
      deleteOwnAccount(managed ? { email: secret.trim() } : { currentPassword: secret }),
    onSuccess: () => {
      useAuthStore.getState().setSignedOut();
      void navigate({ to: "/" });
    },
    onError: (error) => onMessage(failureMessage(error)),
  });

  if (!enabled || query.isPending) return null;

  return (
    <section data-interface-copy className="border-b border-border py-6 sm:py-8">
      <header className="mb-5">
        <h2 className="text-base font-semibold text-fg">{m.account_delete_title()}</h2>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">{m.account_delete_description()}</p>
      </header>
      <div className="grid min-w-0 max-w-2xl gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label className="flex flex-1 flex-col gap-1.5 text-xs text-fg-muted">
          {managed ? m.account_delete_type_email() : m.account_current_password()}
          <input
            type={managed ? "email" : "password"}
            value={secret}
            autoComplete={managed ? "off" : "current-password"}
            onChange={(event) => setSecret(event.target.value)}
            className="h-10 min-w-0 w-full rounded-sm border border-border-strong bg-app px-3 text-sm text-fg"
          />
        </label>
        <button
          type="button"
          disabled={secret.trim().length === 0 || remove.isPending}
          onClick={() => setConfirming(true)}
          className="h-10 w-full rounded-sm border border-danger/50 px-4 text-xs font-medium text-danger-strong transition-colors hover:bg-danger/10 disabled:border-border disabled:text-fg-soft sm:w-auto"
        >
          {m.account_delete_action()}
        </button>
      </div>
      {confirming && (
        <ConfirmModal
          title={m.account_delete_question()}
          description={m.ui_this_action_cannot_be_undone()}
          confirmLabel={m.account_delete_action()}
          onConfirm={() => {
            setConfirming(false);
            remove.mutate();
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
