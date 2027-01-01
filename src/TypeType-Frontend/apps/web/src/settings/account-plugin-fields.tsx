import { useState } from "react";
import { m } from "../paraglide/messages.js";
import type { AccountPlugin, AccountPluginChange, PluginSetting } from "../types/plugins";
import { ToggleSwitch } from "./settings-toggle-switch";

type Props = {
  plugin: AccountPlugin;
  pending: boolean;
  onSave: (change: AccountPluginChange) => void;
};

const INPUT =
  "h-10 min-w-0 w-full rounded-sm border border-border-strong bg-app px-3 text-sm text-fg disabled:opacity-50";
const BUTTON =
  "h-10 rounded-sm border border-border-strong px-3 text-xs text-fg transition-colors hover:border-fg-soft disabled:opacity-50";

export function AccountPluginFields({ plugin, pending, onSave }: Props) {
  if (plugin.fields.length === 0) return null;
  return (
    <div className="flex flex-col gap-4 pt-3">
      {plugin.fields.map((field) => (
        <Field key={field.key} plugin={plugin} field={field} pending={pending} onSave={onSave} />
      ))}
    </div>
  );
}

function Field({ plugin, field, pending, onSave }: Props & { field: PluginSetting }) {
  const description = field.description ? (
    <span className="text-xs text-fg-soft">{field.description}</span>
  ) : null;
  if (field.type === "bool") {
    const checked = (plugin.values[field.key] ?? field.default) === true;
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-fg">{field.label}</span>
          {description}
        </div>
        <ToggleSwitch
          checked={checked}
          ariaLabel={field.label}
          disabled={pending}
          onClick={() => onSave({ settings: { [field.key]: !checked } })}
        />
      </div>
    );
  }
  if (field.type === "secret")
    return <SecretField plugin={plugin} field={field} pending={pending} onSave={onSave} />;
  return <TextField plugin={plugin} field={field} pending={pending} onSave={onSave} />;
}

function TextField({ plugin, field, pending, onSave }: Props & { field: PluginSetting }) {
  const saved = String(plugin.values[field.key] ?? field.default ?? "");
  const [value, setValue] = useState(saved);
  return (
    <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
      {field.label}
      {field.description && <span className="text-fg-soft">{field.description}</span>}
      <div className="flex gap-2">
        <input
          value={value}
          maxLength={500}
          onChange={(event) => setValue(event.target.value)}
          className={INPUT}
        />
        <button
          type="button"
          disabled={pending || value === saved}
          onClick={() => onSave({ settings: { [field.key]: value.trim() === "" ? null : value } })}
          className={BUTTON}
        >
          {m.ui_save()}
        </button>
      </div>
    </label>
  );
}

// A secret never comes back from the server: the field only knows whether one is stored, and stays empty.
function SecretField({ plugin, field, pending, onSave }: Props & { field: PluginSetting }) {
  const [value, setValue] = useState("");
  const stored = plugin.secretsSet[field.key] === true;
  const blocked = !plugin.canStoreSecrets;
  const save = () => {
    onSave({ secrets: { [field.key]: value } });
    setValue("");
  };
  return (
    <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
      {field.label}
      {field.description && <span className="text-fg-soft">{field.description}</span>}
      <div className="flex gap-2">
        <input
          type="password"
          value={value}
          autoComplete="off"
          spellCheck={false}
          disabled={blocked}
          maxLength={4096}
          placeholder={stored ? m.settings_plugins_secret_stored() : ""}
          onChange={(event) => setValue(event.target.value)}
          className={INPUT}
        />
        <button
          type="button"
          disabled={blocked || pending || value === ""}
          onClick={save}
          className={BUTTON}
        >
          {m.ui_save()}
        </button>
        {stored && (
          <button
            type="button"
            disabled={pending}
            onClick={() => onSave({ secrets: { [field.key]: null } })}
            className={BUTTON}
          >
            {m.ui_clear()}
          </button>
        )}
      </div>
      {blocked && <span className="text-fg">{m.settings_plugins_secrets_unavailable()}</span>}
    </label>
  );
}
