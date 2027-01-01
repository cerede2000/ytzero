import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { askedPermissions, toggleDenied } from "../lib/plugin-permissions";
import { m } from "../paraglide/messages.js";
import type { PluginPolicy } from "../types/plugins";
import { AdminPluginPermissions } from "./admin-plugin-permissions";
import { PluginHosts } from "./plugin-hosts";

type Props = {
  name: string;
  policy: PluginPolicy;
  pending: boolean;
  onApprove: (policy: PluginPolicy) => void;
  onCancel: () => void;
};

export function AdminPluginApproval({ name, policy, pending, onApprove, onCancel }: Props) {
  const [answer, setAnswer] = useState(policy);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const permissions = askedPermissions(policy).length > 0;
  const media = policy.anyMedia ? [m.admin_plugins_any_host()] : policy.media;
  const hosts = [
    { label: m.admin_plugins_policy_fetch(), list: policy.fetch },
    { label: m.admin_plugins_policy_media(), list: media },
    { label: m.admin_plugins_policy_urls(), list: policy.urls },
  ];
  if (policy.sockets) hosts.push({ label: m.admin_plugins_policy_sockets(), list: policy.sockets });
  return createPortal(
    <>
      <div
        role="none"
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="plugin-approval-title"
        className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border-strong bg-surface p-5 shadow-2xl"
      >
        <div className="space-y-1">
          <p id="plugin-approval-title" className="text-sm font-semibold text-fg">
            {m.admin_plugins_approval_title({ plugin: name })}
          </p>
          <p className="text-xs text-fg-muted">{m.admin_plugins_approval_description()}</p>
        </div>
        {permissions && (
          <AdminPluginPermissions
            policy={answer}
            pending={pending}
            onToggle={(id) => setAnswer({ ...answer, denied: toggleDenied(answer, id) })}
          />
        )}
        {hosts
          .filter(({ list }) => !permissions || list.length > 0)
          .map(({ label, list }) => (
            <PluginHosts key={label} label={label} hosts={list} />
          ))}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-surface-strong px-3.5 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-soft hover:text-fg"
          >
            {m.portability_cancel()}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => onApprove(answer)}
            className="rounded-lg bg-fg px-3.5 py-1.5 text-sm font-medium text-app transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {m.admin_plugins_approve()}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
