import { type ChangeEvent, type ReactNode, useId } from "react";
import { m } from "../paraglide/messages.js";
import type { AccessMode } from "../types/user";
import { ToggleSwitch } from "./toggle-switch";

export const ADMIN_SECTION = "divide-y divide-border border-t border-border";

const ROW = "flex min-h-14 items-center justify-between gap-4 py-3";

export function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-3">
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <p className="mt-0.5 text-xs text-fg-soft">{description}</p>
    </header>
  );
}

type FieldProps = {
  label: string;
  description?: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  onChange: (value: string) => void;
};

const FIELD =
  "mt-2 w-full rounded-md border border-border-strong bg-app px-3 text-sm text-fg placeholder:text-fg-soft focus:outline-none focus:ring-2 focus:ring-border-strong";

export function AdminTextField({
  label,
  description,
  value,
  placeholder,
  multiline = false,
  maxLength,
  onChange,
}: FieldProps) {
  const id = useId();
  const field = {
    id,
    value,
    placeholder,
    maxLength,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
  };
  return (
    <div className="py-3">
      <label htmlFor={id} className="block text-sm font-medium text-fg">
        {label}
      </label>
      {description && <span className="mt-0.5 block text-xs text-fg-soft">{description}</span>}
      {multiline ? (
        <textarea {...field} rows={6} className={`${FIELD} py-2 leading-relaxed`} />
      ) : (
        <input {...field} className={`${FIELD} h-10`} />
      )}
    </div>
  );
}

type ToggleProps = {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  children?: ReactNode;
};

export function AdminToggleRow({ label, description, checked, onChange, children }: ToggleProps) {
  return (
    <div className={ROW}>
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">{label}</p>
        <p className="mt-0.5 text-xs text-fg-soft">{description}</p>
        {children}
      </div>
      <ToggleSwitch checked={checked} ariaLabel={label} onClick={() => onChange(!checked)} />
    </div>
  );
}

type SelectProps = {
  label: string;
  description: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

export function AdminSelectRow({ label, description, value, options, onChange }: SelectProps) {
  const id = useId();
  return (
    <div className={ROW}>
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-fg">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-fg-soft">{description}</p>
      </div>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 shrink-0 rounded-md border border-border-strong bg-app px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-border-strong"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

type AccessModeProps = {
  value: AccessMode;
  onChange: (value: AccessMode) => void;
};

export function AdminAccessMode({ value, onChange }: AccessModeProps) {
  return (
    <fieldset className="py-3">
      <legend className="text-sm font-medium text-fg">{m.admin_access_mode_label()}</legend>
      <p className="mt-0.5 text-xs text-fg-soft">{m.admin_access_mode_description()}</p>
      <div className="mt-3 grid grid-cols-2 rounded-md border border-border-strong bg-app p-1">
        {(
          [
            ["unrestricted", m.admin_unrestricted_label()],
            ["allow_list", m.admin_parental_label()],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
            className={`min-h-9 rounded px-2 text-xs font-medium transition-colors ${
              value === mode ? "bg-surface-strong text-fg" : "text-fg-muted hover:text-fg"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
