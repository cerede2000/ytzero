import type { LucideIcon } from "lucide-react";
import type { SimpleIcon } from "simple-icons";

export type NoticeIconSource = LucideIcon | SimpleIcon;

/** A brand in its own color, or a plain icon. A black brand follows the text to stay visible on dark. */
export function NoticeIcon({ icon }: { icon: NoticeIconSource }) {
  if (!("path" in icon)) {
    const Icon = icon;
    return <Icon className="size-4 shrink-0" aria-hidden="true" />;
  }
  const color = icon.hex === "000000" ? "currentColor" : `#${icon.hex}`;
  return (
    <svg viewBox="0 0 24 24" fill={color} className="size-4 shrink-0" aria-hidden="true">
      <path d={icon.path} />
    </svg>
  );
}
