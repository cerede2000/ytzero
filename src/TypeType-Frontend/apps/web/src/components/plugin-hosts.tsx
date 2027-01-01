import { m } from "../paraglide/messages.js";

export function PluginHosts({ label, hosts }: { label: string; hosts: string[] }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-fg-muted">{label}</p>
      {hosts.length === 0 ? (
        <p className="text-xs text-fg-soft">{m.admin_plugins_no_host()}</p>
      ) : (
        <ul className="space-y-0.5">
          {hosts.map((host) => (
            <li key={host} className="break-all font-mono text-xs text-fg">
              {host}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
