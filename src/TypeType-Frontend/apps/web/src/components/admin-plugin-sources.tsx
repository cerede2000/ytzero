import { useState } from "react";
import { m } from "../paraglide/messages.js";
import type { PluginSource } from "../types/plugins";
import { ConfirmModal } from "./confirm-modal";
import { ToggleSwitch } from "./toggle-switch";

type Props = {
  sources: PluginSource[];
  pending: boolean;
  onChange: (source: PluginSource, enabled: boolean, acknowledge: boolean) => void;
};

export function AdminPluginSources({ sources, pending, onChange }: Props) {
  const [warning, setWarning] = useState<PluginSource | null>(null);

  function toggle(source: PluginSource) {
    const enabling = !source.enabled;
    if (enabling && source.tier === "community") {
      setWarning(source);
      return;
    }
    onChange(source, enabling, false);
  }

  return (
    <section className="space-y-3">
      <div className="px-1">
        <h2 className="text-sm font-semibold text-fg">{m.admin_plugins_sources()}</h2>
        <p className="mt-1 text-xs text-fg-soft">{m.admin_plugins_sources_description()}</p>
      </div>
      <div className="divide-y divide-border rounded-xl border border-border">
        {sources.map((source) => (
          <div key={source.url} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                {source.tier === "official"
                  ? m.admin_plugins_tier_official()
                  : m.admin_plugins_tier_community()}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-fg-soft">{source.url}</p>
            </div>
            <ToggleSwitch
              checked={source.enabled}
              disabled={pending}
              ariaLabel={m.admin_plugins_source_toggle({ url: source.url })}
              onClick={() => toggle(source)}
            />
          </div>
        ))}
      </div>
      {warning && (
        <ConfirmModal
          title={m.admin_plugins_community_warning_title()}
          description={m.admin_plugins_community_warning()}
          confirmLabel={m.admin_plugins_community_enable()}
          onCancel={() => setWarning(null)}
          onConfirm={() => {
            onChange(warning, true, true);
            setWarning(null);
          }}
        />
      )}
    </section>
  );
}
