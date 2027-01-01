import { useEffect } from "react";
import { createPortal } from "react-dom";
import { PluginHosts } from "../components/plugin-hosts";
import { overlayLayer } from "../lib/overlay-layers";
import { receivedTexts } from "../lib/plugin-permissions";
import { m } from "../paraglide/messages.js";
import type { AccountPlugin } from "../types/plugins";

type Props = {
  plugin: AccountPlugin;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks a user to turn a plugin on, or to accept what an update of a plugin already on wants on top. */
export function AccountPluginWarning({ plugin, pending, onConfirm, onCancel }: Props) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const wanted = plugin.enabled
    ? plugin.receives.filter((permission) => !plugin.accepted?.includes(permission))
    : plugin.receives;
  const hosts = [...new Set([...(plugin.fetch ?? []), ...(plugin.sockets ?? [])])].sort();
  const hasSecrets = plugin.fields.some((field) => field.type === "secret");
  return createPortal(
    <>
      <div
        role="none"
        className={`fixed inset-0 ${overlayLayer.confirm} bg-black/60 backdrop-blur-sm`}
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-plugin-warning-title"
        className={`fixed left-1/2 top-1/2 ${overlayLayer.confirm} flex max-h-[85vh] w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border-strong bg-surface p-5 shadow-2xl`}
      >
        <p id="account-plugin-warning-title" className="text-sm font-semibold text-fg">
          {plugin.enabled
            ? m.settings_plugins_more_title({ plugin: plugin.name })
            : m.settings_plugins_warning_title({ plugin: plugin.name })}
        </p>
        <ul className="space-y-2">
          {receivedTexts(wanted).map(({ id, name, detail }) => (
            <li key={id} className="space-y-0.5">
              <p className="text-xs font-medium text-fg">{name}</p>
              <p className="text-xs text-fg-muted">{detail}</p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-fg-muted">{m.settings_plugins_warning_acts()}</p>
        {(hosts.length > 0 || !plugin.local) && (
          <PluginHosts label={m.settings_plugins_warning_hosts()} hosts={hosts} />
        )}
        {plugin.local && (
          <p className="text-xs text-fg-muted">{m.settings_plugins_warning_local()}</p>
        )}
        {hasSecrets && (
          <p className="text-xs text-fg-muted">{m.settings_plugins_warning_secrets()}</p>
        )}
        {plugin.tier !== "official" && (
          <p className="text-xs text-fg">{m.settings_plugins_warning_community()}</p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-surface-strong px-3.5 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-soft hover:text-fg"
          >
            {m.ui_cancel()}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="rounded-lg bg-fg px-3.5 py-1.5 text-sm font-medium text-app transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {plugin.enabled
              ? m.settings_plugins_more_confirm()
              : m.settings_plugins_warning_confirm()}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
