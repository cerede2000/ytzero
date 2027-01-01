import { type KeyboardEvent, useEffect, useRef } from "react";
import { nextTab } from "../lib/tab-keys";
import { NoticeIcon, type NoticeIconSource } from "./release-notice-icon";

type Tab = { id: string; label: string; icon: NoticeIconSource };

type Props = {
  label: string;
  tabs: Tab[];
  selected: number;
  panelId: string;
  onSelect: (index: number) => void;
};

export function ReleaseNoticeTabs({ label, tabs, selected, panelId, onSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedId = tabs[selected]?.id;

  useEffect(() => {
    const tab = selectedId ? document.getElementById(`${panelId}-${selectedId}`) : null;
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [panelId, selectedId]);

  function onKeyDown(event: KeyboardEvent) {
    const next = nextTab(event.key, selected, tabs.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(next);
    listRef.current?.querySelectorAll("button")[next]?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-5 overflow-x-auto px-5 [scrollbar-width:none] max-sm:px-3.5"
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          id={`${panelId}-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={index === selected}
          aria-controls={panelId}
          tabIndex={index === selected ? 0 : -1}
          onClick={() => onSelect(index)}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-transparent border-b-2 py-2.5 font-medium text-fg-muted text-sm transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 aria-selected:border-accent aria-selected:text-fg"
        >
          <NoticeIcon icon={tab.icon} />
          {tab.label}
        </button>
      ))}
    </div>
  );
}
