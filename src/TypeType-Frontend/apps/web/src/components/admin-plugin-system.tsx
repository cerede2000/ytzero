import { m } from "../paraglide/messages.js";
import { ToggleSwitch } from "./toggle-switch";

type Props = {
  on: boolean | undefined;
  pending: boolean;
  onChange: (on: boolean) => void;
};

export function AdminPluginSystem({ on, pending, onChange }: Props) {
  return (
    <section className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3.5">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{m.admin_plugins_system()}</h2>
        {on !== undefined && (
          <p className="mt-1 text-xs text-fg-soft">
            {on ? m.admin_plugins_system_on() : m.admin_plugins_system_off()}
          </p>
        )}
      </div>
      <ToggleSwitch
        checked={on === true}
        disabled={pending || on === undefined}
        ariaLabel={m.admin_plugins_system_toggle()}
        onClick={() => onChange(!on)}
      />
    </section>
  );
}
