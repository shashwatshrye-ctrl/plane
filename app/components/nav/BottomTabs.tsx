"use client";

import { Icon } from "../ui/Icon";
import { VIEWS, type View } from "./views";

/** The same navigation as the top bar, within thumb reach on phones. */
export default function BottomTabs({
  view,
  onViewChange,
}: {
  view: View | null;
  onViewChange: (view: View | null) => void;
}) {
  return (
    <nav
      aria-label="Main"
      className="z-30 flex shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {[{ id: null, label: "Map", icon: "map" as const }, ...VIEWS].map(({ id, label, icon }) => (
        <button
          key={label}
          type="button"
          aria-current={view === id ? "page" : undefined}
          onClick={() => onViewChange(id)}
          className="flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs text-muted -outline-offset-4 aria-[current=page]:font-bold aria-[current=page]:text-accent"
        >
          <Icon name={icon} className="size-5" />
          {label}
        </button>
      ))}
    </nav>
  );
}
