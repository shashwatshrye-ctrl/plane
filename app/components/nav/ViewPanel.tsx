"use client";

import type { ReactNode } from "react";
import { formatCount } from "../../lib/format";
import { Icon } from "../ui/Icon";
import { VIEW_PANEL_ID, type View } from "./views";

const TITLES: Record<View, string> = {
  flights: "Flights in view",
  airports: "Search by airport",
  traffic: "Traffic right now",
};

/** The panel a navigation link opens: beside the map, or over it on phones. */
export default function ViewPanel({
  view,
  count,
  onClose,
  children,
}: {
  view: View;
  count?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section
      id={VIEW_PANEL_ID}
      aria-labelledby="view-title"
      className="pointer-events-auto absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-surface"
    >
      <div className="flex shrink-0 items-center gap-2 h-14 pl-4 pr-3">
        <h2 id="view-title" className="text-base font-bold">
          {TITLES[view]}
        </h2>
        {count !== undefined && (
          <span className="text-sm tabular-nums text-muted">{formatCount(count)}</span>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="ml-auto grid size-8 place-items-center text-muted hover:text-ink max-md:hidden"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </section>
  );
}
