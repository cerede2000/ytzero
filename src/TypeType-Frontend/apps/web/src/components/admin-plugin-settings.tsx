import { useId, useState } from "react";
import { m } from "../paraglide/messages.js";
import type { PluginSetting } from "../types/plugins";
import { ToggleSwitch } from "./toggle-switch";

type Props = {
  settings: PluginSetting[];
  values: Record<string, unknown>;
  pending: boolean;
  onSave: (values: Record<string, unknown>) => void;
};

const FIELD =
  "w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-fg-soft";

export function AdminPluginSettings({ settings, values, pending, onSave }: Props) {
  const [draft, setDraft] = useState(() => initialDraft(settings, values));
  const formId = useId();

  return (
    <form
      className="space-y-3 rounded-lg border border-border bg-surface-soft/40 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(toValues(settings, draft));
      }}
    >
      {settings.map((setting) => (
        <div key={setting.key} className="space-y-1.5">
          {setting.type === "bool" ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-fg-muted">{setting.label}</span>
              <ToggleSwitch
                checked={draft[setting.key] === "true"}
                ariaLabel={setting.label}
                onClick={() =>
                  setDraft({
                    ...draft,
                    [setting.key]: draft[setting.key] === "true" ? "false" : "true",
                  })
                }
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor={`${formId}-${setting.key}`}
                className="block text-xs font-medium text-fg-muted"
              >
                {setting.label}
              </label>
              {setting.type === "list" ? (
                <textarea
                  id={`${formId}-${setting.key}`}
                  rows={3}
                  value={draft[setting.key]}
                  onChange={(event) => setDraft({ ...draft, [setting.key]: event.target.value })}
                  className={`${FIELD} font-mono`}
                />
              ) : (
                <input
                  id={`${formId}-${setting.key}`}
                  value={draft[setting.key]}
                  onChange={(event) => setDraft({ ...draft, [setting.key]: event.target.value })}
                  className={FIELD}
                />
              )}
            </div>
          )}
          {setting.description && <p className="text-xs text-fg-soft">{setting.description}</p>}
          {setting.type === "list" && (
            <p className="text-xs text-fg-soft">{m.admin_plugins_one_per_line()}</p>
          )}
        </div>
      ))}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="h-8 rounded-md bg-fg px-3 text-xs font-medium text-app disabled:opacity-50"
        >
          {m.admin_plugins_save_settings()}
        </button>
      </div>
    </form>
  );
}

function initialDraft(
  settings: PluginSetting[],
  values: Record<string, unknown>,
): Record<string, string> {
  const draft: Record<string, string> = {};
  for (const setting of settings) {
    const value = setting.key in values ? values[setting.key] : setting.default;
    if (setting.type === "list") draft[setting.key] = Array.isArray(value) ? value.join("\n") : "";
    else if (setting.type === "bool") draft[setting.key] = value === true ? "true" : "false";
    else draft[setting.key] = typeof value === "string" ? value : "";
  }
  return draft;
}

function toValues(
  settings: PluginSetting[],
  draft: Record<string, string>,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const setting of settings) {
    const raw = draft[setting.key] ?? "";
    if (setting.type === "list") {
      values[setting.key] = raw
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    } else if (setting.type === "bool") values[setting.key] = raw === "true";
    else values[setting.key] = raw.trim();
  }
  return values;
}
