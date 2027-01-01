import { useId, useState } from "react";
import { useAuth } from "../hooks/use-auth";
import { useSponsorBlockIdentity } from "../hooks/use-sponsorblock-editor";
import { m } from "../paraglide/messages.js";

const VALID_ID = /^[A-Za-z0-9_-]{30,128}$/;

export function SettingsSponsorBlockIdentity() {
  const id = useId();
  const { isAuthed, isGuest } = useAuth();
  const signedIn = isAuthed && !isGuest;
  const { identity, save } = useSponsorBlockIdentity(signedIn);
  const [edited, setEdited] = useState<string | null>(null);
  if (!signedIn) return null;
  const value = edited ?? identity.data ?? "";
  const changed = edited !== null && edited.trim() !== identity.data;
  const valid = VALID_ID.test(value.trim());
  return (
    <form
      className="flex flex-col gap-2 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && valid) save.mutate(value.trim(), { onSuccess: () => setEdited(null) });
      }}
    >
      <label htmlFor={id} className="text-sm text-fg">
        {m.sponsorblock_identity_title()}
      </label>
      <p className="text-xs text-fg-soft">{m.sponsorblock_identity_description()}</p>
      <div className="flex gap-2">
        <input
          id={id}
          type={edited === null ? "password" : "text"}
          value={value}
          onFocus={() => setEdited((current) => current ?? value)}
          onBlur={() => !changed && setEdited(null)}
          onChange={(event) => setEdited(event.currentTarget.value)}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-sm border border-border bg-app px-2 py-1 font-mono text-xs text-fg"
        />
        <button
          type="submit"
          disabled={!changed || !valid || save.isPending}
          className="rounded-sm border border-border px-3 py-1 text-xs text-fg-muted transition-colors hover:border-fg-soft hover:text-fg disabled:opacity-50"
        >
          {m.ui_save()}
        </button>
      </div>
      {changed && !valid && (
        <p className="text-xs text-danger-strong">{m.sponsorblock_identity_invalid()}</p>
      )}
      {save.isError && (
        <p role="alert" className="text-xs text-danger-strong">
          {save.error.message}
        </p>
      )}
    </form>
  );
}
