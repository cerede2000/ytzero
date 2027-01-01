import type { LucideIcon } from "lucide-react";

type Props = {
  buttonRef?: React.Ref<HTMLButtonElement>;
  icon: LucideIcon;
  label: string;
  caption?: string;
  active?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

export function ShortsActionButton({
  buttonRef,
  icon: Icon,
  label,
  caption,
  active,
  expanded,
  disabled,
  onClick,
}: Props) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      aria-expanded={expanded}
      className="shorts-action"
    >
      <span className="shorts-action-icon">
        <Icon aria-hidden="true" />
      </span>
      <span className="shorts-action-caption">{caption ?? label}</span>
    </button>
  );
}
