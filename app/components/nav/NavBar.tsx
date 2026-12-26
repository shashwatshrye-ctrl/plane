"use client";

import type { LiveFeed } from "../../hooks/useLiveFlights";
import FeedStatus from "./FeedStatus";
import { PlaneIcon } from "../ui/Icon";
import SearchBox from "../search/SearchBox";
import type { Flight, Settings } from "../../lib/types";
import { VIEW_PANEL_ID, VIEWS, type View } from "./views";

interface NavBarProps {
  view: View | null;
  onViewChange: (view: View | null) => void;
  onHome: () => void;
  feed: LiveFeed;
  airborne: number;
  refreshing: boolean;
  onRefresh: () => void;
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
}

export default function NavBar({
  view,
  onViewChange,
  onHome,
  feed,
  airborne,
  refreshing,
  onRefresh,
  settings,
  onSelectFlight,
}: NavBarProps) {
  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 md:gap-6 md:px-5">
      <button
        type="button"
        onClick={onHome}
        title="Back to the world map"
        className="flex shrink-0 items-center gap-2 rounded-lg text-lg font-bold tracking-tight"
      >
        <PlaneIcon className="size-6 text-accent" heading={45} />
        <span className="max-md:sr-only">Plane Tracker</span>
      </button>

      <nav aria-label="Main" className="flex self-stretch max-md:hidden">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-expanded={view === id}
            aria-controls={VIEW_PANEL_ID}
            onClick={() => onViewChange(view === id ? null : id)}
            className="relative px-3 text-sm text-muted -outline-offset-4 after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 hover:text-ink aria-expanded:font-bold aria-expanded:text-ink aria-expanded:after:bg-accent"
          >
            {label}
          </button>
        ))}
      </nav>

      <SearchBox flights={feed.flights} settings={settings} onSelectFlight={onSelectFlight} />
      <FeedStatus feed={feed} count={airborne} refreshing={refreshing} onRefresh={onRefresh} />

      {feed.loaded > 0 && feed.loaded < 1 && (
        <div
          role="progressbar"
          aria-label="Flights loaded"
          aria-valuenow={Math.round(feed.loaded * 100)}
          className="absolute -bottom-px left-0 h-0.5 bg-accent transition-[width] duration-500"
          style={{ width: `${feed.loaded * 100}%` }}
        />
      )}
    </header>
  );
}
