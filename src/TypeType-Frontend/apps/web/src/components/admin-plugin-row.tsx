import { ArrowUpCircle, Power, Settings2, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toApiUrl } from "../lib/env";
import { askedPermissions, toggleDenied } from "../lib/plugin-permissions";
import { m } from "../paraglide/messages.js";
import type { InstalledPlugin, PluginPermission } from "../types/plugins";
import { ActionButton } from "./admin-action-button";
import { AdminPluginPermissions } from "./admin-plugin-permissions";
import { PluginIcon } from "./plugin-icon";

type PluginRowActions = {
  onToggle: () => void;
  onUpdate?: () => void;
  onRollback?: () => void;
  onSettings: () => void;
  onDeny: (denied: PluginPermission[]) => void;
  onRemove: () => void;
};

type Props = {
  plugin: InstalledPlugin;
  systemOn: boolean;
  latest: string | null;
  pending: boolean;
  actions: PluginRowActions;
  children?: ReactNode;
};

export function AdminPluginRow({ plugin, systemOn, latest, pending, actions, children }: Props) {
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const status = plugin.status;
  const policy = plugin.approvedPolicy;
  const name = status?.manifest?.name ?? plugin.id;
  const state = pluginState(plugin, systemOn);
  const lastError = status?.stats.lastError;
  return (
    <article className={`space-y-3 px-4 py-3.5 ${state.active ? "" : "opacity-75"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <PluginIcon src={plugin.icon ? toApiUrl(plugin.icon) : undefined} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-medium text-fg">{name}</h3>
              <span className="text-xs text-fg-soft">
                <span className="font-mono">{plugin.current.version}</span> ·{" "}
                {tierName(plugin.tier)}
              </span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${state.active ? "bg-emerald-500" : "bg-fg-soft"}`}
              />
              <span className="text-[11px] text-fg-soft">{state.label}</span>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-fg-muted">{plugin.id}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ActionButton
            label={plugin.enabled ? m.admin_plugins_disable() : m.admin_plugins_enable()}
            disabled={pending}
            onClick={actions.onToggle}
          >
            <Power size={14} />
          </ActionButton>
          {latest && actions.onUpdate && (
            <ActionButton
              label={m.admin_plugins_update({ version: latest })}
              disabled={pending}
              onClick={actions.onUpdate}
            >
              <ArrowUpCircle size={14} />
            </ActionButton>
          )}
          {plugin.previous && actions.onRollback && (
            <ActionButton
              label={m.admin_plugins_rollback({ version: plugin.previous.version })}
              disabled={pending}
              onClick={actions.onRollback}
            >
              <Undo2 size={14} />
            </ActionButton>
          )}
          {askedPermissions(policy).length > 0 && (
            <ActionButton
              label={m.admin_plugins_permissions()}
              disabled={pending}
              onClick={() => setPermissionsOpen(!permissionsOpen)}
            >
              <ShieldCheck size={14} />
            </ActionButton>
          )}
          {(status?.manifest?.settings?.length ?? 0) > 0 && (
            <ActionButton
              label={m.admin_plugins_settings()}
              disabled={pending}
              onClick={actions.onSettings}
            >
              <Settings2 size={14} />
            </ActionButton>
          )}
          <ActionButton
            label={m.admin_plugins_remove()}
            disabled={pending}
            onClick={actions.onRemove}
            danger
          >
            <Trash2 size={14} />
          </ActionButton>
        </div>
      </div>
      {status && (
        <p className="text-xs text-fg-soft">
          {m.admin_plugins_stats({
            calls: status.stats.calls,
            errors: status.stats.errors,
            p95: status.stats.p95Ms,
          })}
        </p>
      )}
      {(plugin.loadError || lastError) && (
        <p className="break-words text-xs text-danger-strong">
          {plugin.loadError
            ? m.admin_plugins_load_error({ detail: plugin.loadError })
            : lastError &&
              m.admin_plugins_last_error({
                code: lastError.code,
                source: lastError.source,
                detail: lastError.detail,
                requestId: lastError.requestId,
              })}
        </p>
      )}
      {permissionsOpen && (
        <AdminPluginPermissions
          policy={policy}
          usage={status?.usage}
          pending={pending}
          onToggle={(permission) => actions.onDeny(toggleDenied(policy, permission))}
        />
      )}
      {children}
    </article>
  );
}

function pluginState(
  plugin: InstalledPlugin,
  systemOn: boolean,
): { label: string; active: boolean } {
  if (!systemOn) return { label: m.admin_plugins_state_system_off(), active: false };
  if (plugin.quarantined) return { label: m.admin_plugins_state_quarantined(), active: false };
  if (!plugin.enabled) return { label: m.admin_plugins_state_disabled(), active: false };
  if (plugin.loadError || !plugin.status)
    return { label: m.admin_plugins_state_not_loaded(), active: false };
  if (plugin.status.breaker !== "closed")
    return { label: m.admin_plugins_state_paused(), active: false };
  return { label: m.admin_plugins_state_active(), active: true };
}

function tierName(tier: InstalledPlugin["tier"]): string {
  const names = {
    official: m.admin_plugins_tier_official,
    community: m.admin_plugins_tier_community,
    local: m.admin_plugins_tier_local,
  };
  return names[tier]();
}
