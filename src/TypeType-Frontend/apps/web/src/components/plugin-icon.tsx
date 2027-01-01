import { Puzzle } from "lucide-react";

// A plugin without an icon of its own gets the neutral puzzle piece.
export function PluginIcon({ src }: { src: string | undefined }) {
  if (!src)
    return (
      <Puzzle size={28} strokeWidth={1.5} className="shrink-0 text-fg-soft" aria-hidden="true" />
    );
  return <img src={src} alt="" width={28} height={28} className="size-7 shrink-0 object-contain" />;
}
