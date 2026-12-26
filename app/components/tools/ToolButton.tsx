import { Icon, type IconName } from "../ui/Icon";

export default function ToolButton({
  icon,
  label,
  pressed,
  expanded,
  badge = 0,
  onClick,
}: {
  icon: IconName;
  label: string;
  /** For on/off buttons. */
  pressed?: boolean;
  /** For buttons that open a menu. */
  expanded?: boolean;
  badge?: number;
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
      className="relative grid size-10 place-items-center rounded-2xl hover:bg-sunk aria-expanded:bg-sunk aria-pressed:bg-ink aria-pressed:text-surface"
    >
      <Icon name={icon} className="size-5" />
      {badge > 0 && (
        <span aria-hidden="true" className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-ink text-[10px] font-bold text-surface">
          {badge}
        </span>
      )}
    </button>
  );
}
