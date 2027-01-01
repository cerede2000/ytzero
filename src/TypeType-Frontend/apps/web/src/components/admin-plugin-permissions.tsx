import { askedPermissions } from "../lib/plugin-permissions";
import { m } from "../paraglide/messages.js";
import type { PluginPermission, PluginPolicy, PluginUsage } from "../types/plugins";
import { ToggleSwitch } from "./toggle-switch";

type Props = {
  policy: PluginPolicy;
  usage?: PluginUsage;
  pending: boolean;
  onToggle: (permission: PluginPermission) => void;
};

export function AdminPluginPermissions({ policy, usage, pending, onToggle }: Props) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-fg-muted">{m.admin_plugins_permissions()}</p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {askedPermissions(policy).map(({ id, name, lines }) => {
          const used = usage?.permissions[id];
          return (
            <li key={id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-fg">{name}</p>
                {lines.map((line) => (
                  <p
                    key={line}
                    className={`text-xs text-fg-muted ${id === "local" ? "break-all font-mono" : ""}`}
                  >
                    {line}
                  </p>
                ))}
                {used && (
                  <p className="text-[11px] text-fg-soft">
                    {m.admin_plugins_permission_usage({
                      calls: used.calls,
                      refused: used.refused,
                    })}
                  </p>
                )}
              </div>
              <ToggleSwitch
                checked={!policy.denied?.includes(id)}
                ariaLabel={name}
                disabled={pending}
                onClick={() => onToggle(id)}
              />
            </li>
          );
        })}
      </ul>
      {usage && (
        <p className="text-[11px] text-fg-soft">{m.admin_plugins_users({ users: usage.users })}</p>
      )}
    </div>
  );
}
