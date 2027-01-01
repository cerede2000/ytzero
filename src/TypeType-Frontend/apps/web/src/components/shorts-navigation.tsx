import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import { m } from "../paraglide/messages.js";

type Props = {
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
};

export function ShortsNavigation({ onPrev, onNext, hasPrev, hasNext }: Props) {
  return (
    <div className="shorts-navigation">
      <NavButton
        icon={ArrowUp}
        onClick={onPrev}
        disabled={!hasPrev}
        label={m.player_previous_video()}
      />
      <NavButton icon={ArrowDown} onClick={onNext} disabled={!hasNext} label={m.ui_next()} />
    </div>
  );
}

type NavButtonProps = {
  icon: LucideIcon;
  onClick: () => void;
  disabled: boolean;
  label: string;
};

function NavButton({ icon: Icon, onClick, disabled, label }: NavButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-14 items-center justify-center rounded-full bg-surface-strong text-fg transition-[background-color,opacity,scale] duration-200 hover:bg-surface-soft active:scale-95 disabled:pointer-events-none disabled:opacity-0"
    >
      <Icon className="size-6" aria-hidden="true" />
    </button>
  );
}
