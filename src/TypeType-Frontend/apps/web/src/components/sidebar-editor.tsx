import { useState } from "react";
import { moveSidebarEntry, type SidebarEntry } from "../lib/sidebar-layout";
import { m } from "../paraglide/messages.js";
import type { NavItem } from "./nav-items";

type Props = {
  entries: SidebarEntry<NavItem>[];
  onDone: (entries: SidebarEntry<NavItem>[]) => void;
  onCancel: () => void;
};

const ICON_BUTTON =
  "inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-surface-strong hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
const ARROW_BUTTON =
  "inline-flex h-5 w-7 items-center justify-center rounded text-fg-muted hover:bg-surface-strong hover:text-fg disabled:opacity-25 disabled:hover:bg-transparent";

function Glyph({ children }: { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function SidebarEditor({ entries, onDone, onCancel }: Props) {
  const [draft, setDraft] = useState(entries);
  const toggle = (index: number) =>
    setDraft((list) =>
      list.map((entry, i) => (i === index ? { ...entry, visible: !entry.visible } : entry)),
    );
  const move = (index: number, by: number) =>
    setDraft((list) => moveSidebarEntry(list, index, index + by));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto">
        {draft.map((entry, index) => {
          const name = entry.item.label();
          return (
            <li
              key={entry.item.id}
              className={`flex h-10 items-center gap-1 rounded-md pl-2 ${entry.visible ? "text-fg" : "text-fg-muted"}`}
            >
              <span
                className={`flex-1 truncate text-sm font-medium ${entry.visible ? "" : "line-through"}`}
              >
                {name}
              </span>
              <span className="flex flex-shrink-0 flex-col">
                <button
                  type="button"
                  className={ARROW_BUTTON}
                  disabled={index === 0}
                  aria-label={m.nav_item_up({ name })}
                  onClick={() => move(index, -1)}
                >
                  <Glyph>
                    <path d="M18 15l-6-6-6 6" />
                  </Glyph>
                </button>
                <button
                  type="button"
                  className={ARROW_BUTTON}
                  disabled={index === draft.length - 1}
                  aria-label={m.nav_item_down({ name })}
                  onClick={() => move(index, 1)}
                >
                  <Glyph>
                    <path d="M6 9l6 6 6-6" />
                  </Glyph>
                </button>
              </span>
              <button
                type="button"
                className={ICON_BUTTON}
                aria-pressed={entry.visible}
                aria-label={entry.visible ? m.nav_item_hide({ name }) : m.nav_item_show({ name })}
                onClick={() => toggle(index)}
              >
                <Glyph>
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                  {!entry.visible && <path d="M3 3l18 18" />}
                </Glyph>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex gap-2 px-1">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-border-strong text-sm font-medium text-fg hover:bg-surface-strong"
        >
          {m.nav_customize_cancel()}
        </button>
        <button
          type="button"
          onClick={() => onDone(draft)}
          className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-accent text-sm font-medium text-white transition-colors hover:bg-accent-strong"
        >
          {m.nav_customize_done()}
        </button>
      </div>
    </div>
  );
}

export function SidebarEditButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={m.nav_customize()}
      title={m.nav_customize()}
      className={`${ICON_BUTTON} ml-auto mt-1`}
    >
      <Glyph>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
      </Glyph>
    </button>
  );
}
