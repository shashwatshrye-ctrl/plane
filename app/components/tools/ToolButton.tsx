import type { ReactNode } from "react";
import { Icon, type IconName } from "../ui/Icon";

export default function ToolButton({
  icon,
  children,
  label,
  pressed,
  expanded,
  badge = 0,
  className = "",
  onClick,
}: {
  icon?: IconName;
  /** Drawn in place of an icon. */
  children?: ReactNode;
  label: string;
  /** For on/off buttons. */
  pressed?: boolean;
  /** For buttons that open a menu. */
  expanded?: boolean;
  badge?: number;
  className?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={badge ? `${label}, ${badge} active` : label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      className={`relative grid size-10 place-items-center text-muted -outline-offset-2 hover:bg-sunk hover:text-ink aria-expanded:bg-sunk aria-expanded:text-ink aria-pressed:text-accent ${className}`}
    >
      {icon ? <Icon name={icon} className="size-4.5" /> : children}
      {badge > 0 && (
        <span aria-hidden="true" className="absolute right-1 top-1 grid size-3.5 place-items-center rounded-sm bg-accent text-[9px] font-bold text-surface">
          {badge}
        </span>
      )}
    </button>
  );
}
