import { useState } from "react";
import { useAdminPlugins } from "../hooks/use-admin-plugins";
import { useDebouncedValue } from "../hooks/use-debounced-value";
import { adminPluginErrorMessage, approvalPolicy } from "../lib/plugin-admin-error";
import { m } from "../paraglide/messages.js";
import type { InstalledPlugin, PluginPolicy } from "../types/plugins";
import { AdminPluginApproval } from "./admin-plugin-approval";
import { AdminPluginCatalog } from "./admin-plugin-catalog";
import { AdminPluginRow } from "./admin-plugin-row";
import { AdminPluginSettings } from "./admin-plugin-settings";
import { AdminPluginSources } from "./admin-plugin-sources";
import { AdminPluginSystem } from "./admin-plugin-system";
import { ConfirmModal } from "./confirm-modal";

type Props = {
  enabled: boolean;
  onToast: (message: string) => void;
};

type Approval = {
  name: string;
  policy: PluginPolicy;
  done: string;
  run: (approve: PluginPolicy) => Promise<unknown>;
};

export function AdminPluginsSection({ enabled, onToast }: Props) {
  const [query, setQuery] = useState("");
  const plugins = useAdminPlugins(enabled, useDebouncedValue(query.trim(), 300));
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [removing, setRemoving] = useState<InstalledPlugin | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = new Map(
    (plugins.catalog.data?.entries ?? []).map((entry) => [
      entry.id,
      entry.versions?.[0]?.version ?? null,
    ]),
  );

  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await run();
      onToast(done);
    } catch (error) {
      onToast(adminPluginErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  // A change that widens what the plugin reaches comes back with the policy to approve, then runs again with it.
  async function approvable(
    name: string,
    run: (approve: PluginPolicy | null) => Promise<unknown>,
    done: string,
  ) {
    setBusy(true);
    try {
      await run(null);
      onToast(done);
    } catch (error) {
      const policy = approvalPolicy(error);
      if (policy) setApproval({ name, policy, done, run });
      else onToast(adminPluginErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const on = plugins.system.data?.enabled;
  const installed = plugins.installed.data ?? [];
  return (
    <div className="space-y-8">
      <AdminPluginSystem
        on={on}
        pending={busy}
        onChange={(value) =>
          act(
            () => plugins.turn.mutateAsync(value),
            value ? m.admin_plugins_system_turned_on() : m.admin_plugins_system_turned_off(),
          )
        }
      />
      {(on || installed.length > 0) && (
        <section className="space-y-3">
          <div className="px-1">
            <h2 className="text-sm font-semibold text-fg">{m.admin_plugins_installed()}</h2>
            <p className="mt-1 text-xs text-fg-soft">{m.admin_plugins_installed_description()}</p>
          </div>
          {plugins.installed.isPending ? (
            <p className="px-1 text-xs text-fg-soft">{m.admin_plugins_loading()}</p>
          ) : plugins.installed.isError ? (
            <p className="px-1 text-xs text-danger-strong">
              {adminPluginErrorMessage(plugins.installed.error)}
            </p>
          ) : installed.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-sm text-fg-soft">
              {m.admin_plugins_none_installed()}
            </p>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {installed.map((plugin) => {
                const name = plugin.status?.manifest?.name ?? plugin.id;
                const newer = latest.get(plugin.id);
                return (
                  <AdminPluginRow
                    key={plugin.id}
                    plugin={plugin}
                    systemOn={on === true}
                    latest={newer && newer !== plugin.current.version ? newer : null}
                    pending={busy}
                    actions={{
                      onToggle: () =>
                        act(
                          () =>
                            plugins.toggle.mutateAsync({ id: plugin.id, value: !plugin.enabled }),
                          plugin.enabled
                            ? m.admin_plugins_disabled({ plugin: name })
                            : m.admin_plugins_enabled({ plugin: name }),
                        ),
                      onUpdate: () =>
                        approvable(
                          name,
                          (approve) => plugins.update.mutateAsync({ id: plugin.id, approve }),
                          m.admin_plugins_updated({ plugin: name }),
                        ),
                      onRollback: on
                        ? () =>
                            act(
                              () => plugins.rollback.mutateAsync(plugin.id),
                              m.admin_plugins_rolled_back({ plugin: name }),
                            )
                        : undefined,
                      onSettings: () =>
                        setSettingsFor(settingsFor === plugin.id ? null : plugin.id),
                      onDeny: (denied) =>
                        act(
                          () => plugins.deny.mutateAsync({ id: plugin.id, denied }),
                          m.admin_plugins_permissions_saved({ plugin: name }),
                        ),
                      onRemove: () => setRemoving(plugin),
                    }}
                  >
                    {settingsFor === plugin.id && plugin.status?.manifest?.settings && (
                      <AdminPluginSettings
                        settings={plugin.status.manifest.settings}
                        values={plugin.settings}
                        pending={busy}
                        onSave={(value) =>
                          approvable(
                            name,
                            (approve) =>
                              plugins.settings.mutateAsync({ id: plugin.id, approve, value }),
                            m.admin_plugins_settings_saved({ plugin: name }),
                          )
                        }
                      />
                    )}
                  </AdminPluginRow>
                );
              })}
            </div>
          )}
        </section>
      )}
      {on && (
        <>
          <AdminPluginCatalog
            query={query}
            catalog={plugins.catalog.data}
            loading={plugins.catalog.isPending}
            pending={busy}
            onQuery={setQuery}
            onInstall={(entry) =>
              approvable(
                entry.name,
                (approve) => plugins.install.mutateAsync({ id: entry.id, approve }),
                m.admin_plugins_installed_toast({ plugin: entry.name }),
              )
            }
          />
          <AdminPluginSources
            sources={plugins.sources.data ?? []}
            pending={busy}
            onChange={(source, value, acknowledge) =>
              act(
                () => plugins.source.mutateAsync({ url: source.url, value, acknowledge }),
                m.admin_plugins_sources_saved(),
              )
            }
          />
        </>
      )}
      {approval && (
        <AdminPluginApproval
          name={approval.name}
          policy={approval.policy}
          pending={busy}
          onCancel={() => setApproval(null)}
          onApprove={(policy) => {
            const { done, run } = approval;
            setApproval(null);
            void act(() => run(policy), done);
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          title={m.admin_plugins_remove_title({
            plugin: removing.status?.manifest?.name ?? removing.id,
          })}
          description={m.admin_plugins_remove_description()}
          confirmLabel={m.admin_plugins_remove()}
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            const { id, status } = removing;
            setRemoving(null);
            void act(
              () => plugins.remove.mutateAsync(id),
              m.admin_plugins_removed({ plugin: status?.manifest?.name ?? id }),
            );
          }}
        />
      )}
    </div>
  );
}
