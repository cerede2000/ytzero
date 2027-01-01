import { FileAudio, FileVideo } from "lucide-react";

type Props = {
  active: boolean;
  onClick: () => void;
  label: string;
  mode: "video" | "audio";
};

export function DownloadModeButton({ active, onClick, label, mode }: Props) {
  const Icon = mode === "video" ? FileVideo : FileAudio;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors ${
        active ? "bg-app text-fg shadow-sm" : "text-fg-muted hover:text-fg"
      }`}
    >
      <Icon size={14} aria-hidden="true" />
      {label}
    </button>
  );
}
