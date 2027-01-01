import { useState } from "react";
import { ConfirmModal } from "../components/confirm-modal";
import { PluginIcon } from "../components/plugin-icon";
import { useAccountPluginChanges, useAccountPlugins } from "../hooks/use-account-plugins";
import { ApiError } from "../lib/api";
import { toApiUrl } from "../lib/env";
import { receivedTexts } from "../lib/plugin-permissions";
import { m } from "../paraglide/messages.js";
import type { AccountPlugin, AccountPluginChange } from "../types/plugins";
import { AccountPluginFields } from "./account-plugin-fields";
import { AccountPluginWarning } from "./account-plugin-warning";
import { ToggleSwitch } from "./settings-toggle-switch";

const GROUP = "divide-y divide-border border-y border-border";

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "plugin_field_invalid" && typeof error.details?.field === "string")
      return m.settings_plugins_error_field({ field: error.details.field });
    if (error.code === "plugin_secrets_unavailable")
      return m.settings_plugins_secrets_unavailable();
  }
  return m.settings_plugins_error();
}

export function SettingsPlugins() {
  const query = useAccountPlugins(true);
  const { save, remove } = useAccountPluginChanges();
  const [asking, setAsking] = useState<AccountPlugin | null>(null);
  const [turningOff, setTurningOff] = useState<AccountPlugin | null>(null);
  const plugins = query.data ?? [];
  const error = save.error ?? remove.error;
  const change = (plugin: AccountPlugin, next: AccountPluginChange) =>
    save.mutate({ id: plugin.id, change: next });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">{m.settings_plugins_intro()}</p>
      {error && (
        <p role="alert" className="text-sm text-fg">
          {saveErrorMessage(error)}
        </p>
      )}
      <div className={GROUP}>
        {query.isPending ? (
          <div className="py-4 text-sm text-fg-muted">{m.ui_loading()}</div>
        ) : plugins.length === 0 ? (
          <div className="py-4 text-sm text-fg-muted">{m.settings_plugins_empty()}</div>
        ) : (
          plugins.map((plugin) => (
            <div key={plugin.id} className="py-4">
              <div className="flex items-center gap-3">
                <PluginIcon src={plugin.icon ? toApiUrl(plugin.icon) : undefined} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm text-fg">{plugin.name}</span>
                  {plugin.description && (
                    <span className="text-xs text-fg-soft">{plugin.description}</span>
                  )}
                </div>
                <ToggleSwitch
                  checked={plugin.enabled}
                  ariaLabel={m.settings_plugins_toggle({ plugin: plugin.name })}
                  disabled={save.isPending || remove.isPending}
                  onClick={() => (plugin.enabled ? setTurningOff(plugin) : setAsking(plugin))}
                />
              </div>
              {plugin.enabled && (
                <AccountPluginReceives
                  plugin={plugin}
                  pending={save.isPending}
                  onReview={() => setAsking(plugin)}
                />
              )}
              {plugin.enabled && (
                <AccountPluginFields
                  plugin={plugin}
                  pending={save.isPending}
                  onSave={(next) => change(plugin, next)}
                />
              )}
            </div>
          ))
        )}
      </div>
      {asking && (
        <AccountPluginWarning
          plugin={asking}
          pending={save.isPending}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            change(asking, { acknowledged: true, accept: asking.receives });
            setAsking(null);
          }}
        />
      )}
      {turningOff && (
        <ConfirmModal
          title={m.settings_plugins_off_title({ plugin: turningOff.name })}
          description={m.settings_plugins_off_description()}
          confirmLabel={m.settings_plugins_off_confirm()}
          onCancel={() => setTurningOff(null)}
          onConfirm={() => {
            remove.mutate(turningOff.id);
            setTurningOff(null);
          }}
        />
      )}
    </div>
  );
}

type ReceivesProps = { plugin: AccountPlugin; pending: boolean; onReview: () => void };

// A server from before permissions accepts for its users, so it says nothing of what they accepted.
function AccountPluginReceives({ plugin, pending, onReview }: ReceivesProps) {
  const accepted = plugin.accepted ?? plugin.receives;
  const names = receivedTexts(accepted.filter((id) => plugin.receives.includes(id)));
  const more = plugin.receives.some((id) => !accepted.includes(id));
  return (
    <div className="flex flex-col gap-2 pt-3">
      {names.length > 0 && (
        <p className="text-xs text-fg-muted">
          {m.settings_plugins_receives()} {names.map(({ name }) => name).join(" · ")}
        </p>
      )}
      {more && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-fg">{m.settings_plugins_more({ plugin: plugin.name })}</p>
          <button
            type="button"
            disabled={pending}
            onClick={onReview}
            className="h-9 shrink-0 rounded-sm border border-border-strong px-3 text-xs text-fg transition-colors hover:border-fg-soft disabled:opacity-50"
          >
            {m.settings_plugins_more_review()}
          </button>
        </div>
      )}
    </div>
  );
}
