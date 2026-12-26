"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CockpitHudModal from "./components/CockpitHudModal";
import FlightCard, { MissingFlight } from "./components/FlightCard";
import FlightMap, { type FlightMapHandle, type ViewState } from "./components/FlightMap";
import MapTools, { AltitudeLegend, ToolButton } from "./components/MapTools";
import SearchPanel from "./components/SearchPanel";
import {
  ALTITUDE_LIMIT,
  DEFAULT_FILTERS,
  SPEED_LIMIT,
  type Filters,
  type Flight,
} from "./components/types";
import { useFlightDetails } from "./hooks/useFlightDetails";
import { useLiveFlights, type MapView } from "./hooks/useLiveFlights";
import { useRouteSearch } from "./hooks/useRouteSearch";
import { useSettings } from "./hooks/useSettings";
import { formatAge, formatCount } from "./lib/format";
import { dropSpikes, joinTrack, matchesFilters } from "./lib/aircraft";
import { fillGaps, greatCircle, routeProgress, type LatLng } from "./lib/geo";

const LIMITS = { altitude: ALTITUDE_LIMIT, speed: SPEED_LIMIT };
const NO_TRACK: never[] = [];

const isWide = () => window.matchMedia("(min-width: 48rem)").matches;

function readSharedFlight() {
  const id = new URLSearchParams(window.location.search).get("flight")?.toLowerCase();
  return id && /^[0-9a-f]{6}$/.test(id) ? id : null;
}

export default function FlightDashboard() {
  const mapRef = useRef<FlightMapHandle>(null);
  const viewRef = useRef<MapView | null>(null);
  const [view, setView] = useState<ViewState | null>(null);
  const { feed, refreshing, refresh } = useLiveFlights(viewRef);
  const [settings, updateSettings] = useSettings();

  const [selectedId, setSelectedId] = useState(readSharedFlight);
  const [lastSeen, setLastSeen] = useState<Flight | null>(null);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [listOpen, setListOpen] = useState(false);
  /** The flight was picked from the list, so closing it goes back there. */
  const [fromList, setFromList] = useState(false);
  const [following, setFollowing] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);

  // Keep showing the last values when a selected aircraft drops out of the feed.
  const liveFlight = useMemo(
    () => feed.flights.find((flight) => flight.id === selectedId) ?? null,
    [feed.flights, selectedId],
  );
  if (liveFlight && liveFlight !== lastSeen) setLastSeen(liveFlight);
  const selected = liveFlight ?? (lastSeen?.id === selectedId ? lastSeen : null);
  const loaded = feed.loaded === 1;
  const detailsOpen = selectedId !== null && (selected !== null || loaded);

  const { details, loading: detailsLoading } = useFlightDetails(selected);

  const routeSearch = useRouteSearch(feed.flights);
  // A finished route search takes the place of the filters.
  const routed = routeSearch.active && !routeSearch.loading ? routeSearch.results : null;
  const filtered = useMemo(
    () =>
      routed?.map(({ flight }) => flight) ??
      feed.flights.filter((flight) => matchesFilters(flight, filters, LIMITS)),
    [feed.flights, filters, routed],
  );
  // The selected aircraft stays on the map even if a filter would hide it.
  const onMap = useMemo(
    () => (selected && !filtered.includes(selected) ? [...filtered, selected] : filtered),
    [filtered, selected],
  );
  const inView = useMemo(() => {
    if (!view) return filtered;
    const { south, north, west, east } = view.bounds;
    return filtered.filter(({ latitude, longitude }) => {
      if (latitude < south || latitude > north) return false;
      // Bounds may run past ±180° when the map has been dragged around.
      const shifted = longitude + 360 * Math.ceil((west - longitude) / 360);
      return shifted <= east;
    });
  }, [filtered, view]);
  const airborneCount = useMemo(
    () => feed.flights.filter((flight) => !flight.onGround).length,
    [feed.flights],
  );
  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { country } of feed.flights) {
      if (country) counts.set(country, (counts.get(country) ?? 0) + 1);
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  }, [feed.flights]);
  const activeFilterCount = (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).filter(
    (key) => filters[key] !== DEFAULT_FILTERS[key],
  ).length;

  const observed = selectedId ? feed.history.get(selectedId) : undefined;
  const track = useMemo(
    () => dropSpikes(joinTrack(details?.track ?? NO_TRACK, observed ?? NO_TRACK)),
    [details, observed],
  );
  const route = useMemo(() => {
    if (!details?.route || !selected) return null;
    const { origin, destination } = details.route;
    const fits = routeProgress(
      [origin.latitude, origin.longitude],
      [destination.latitude, destination.longitude],
      [selected.latitude, selected.longitude],
    );
    return fits && details.route;
  }, [details, selected]);
  const overlay = useMemo(() => {
    if (!selected) return null;
    const position: LatLng = [selected.latitude, selected.longitude];
    const airports = route ? [route.origin, route.destination] : [];
    return {
      flown: fillGaps(track.map((point): LatLng => [point.latitude, point.longitude])),
      ahead: route
        ? greatCircle(position, [route.destination.latitude, route.destination.longitude])
        : [],
      airports: airports.map((airport) => ({
        position: [airport.latitude, airport.longitude] as LatLng,
        label: airport.iata ?? airport.icao,
      })),
    };
  }, [selected, route, track]);

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    setFollowing(false);
    setFromList(false);
    if (id === null) setCockpitOpen(false);
    else setListOpen(false);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("flight", id);
    else url.searchParams.delete("flight");
    window.history.replaceState(null, "", url);
  }, []);

  /** Selecting from a list also moves the map; clicking the map does not. */
  const selectAndShow = useCallback(
    (flight: Flight) => {
      select(flight.id);
      setFromList(true);
      mapRef.current?.focusFlight(flight);
    },
    [select],
  );

  const goTo = useCallback((center: LatLng, zoom: number) => {
    setFollowing(false);
    mapRef.current?.goTo(center, zoom);
  }, []);

  const { from, to } = routeSearch;
  useEffect(() => {
    if (!from || !to) return;
    mapRef.current?.showBoth([from.latitude, from.longitude], [to.latitude, to.longitude]);
  }, [from, to]);

  // Fly to a shared flight the first time it turns up in the feed.
  const sharedId = useRef(selectedId);
  useEffect(() => {
    if (!selected || sharedId.current !== selected.id) return;
    sharedId.current = null;
    mapRef.current?.focusFlight(selected);
  }, [selected]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !cockpitOpen) select(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [select, cockpitOpen]);

  const handleViewChange = useCallback((next: ViewState) => {
    viewRef.current = { ...next.center, zoom: next.zoom };
    setView(next);
  }, []);
  const closeCard = () => {
    select(null);
    setListOpen(fromList);
  };
  const stopFollowing = useCallback(() => setFollowing(false), []);

  return (
    <div
      data-theme={settings.mapType === "light" ? "day" : "night"}
      className="relative h-dvh overflow-hidden text-ink"
    >
      <h1 className="sr-only">Plane Tracker</h1>
      <main>
        <FlightMap
          ref={mapRef}
          flights={onMap}
          selectedId={selectedId}
          overlay={overlay}
          settings={settings}
          showWeather={showWeather}
          following={following && liveFlight !== null}
          onSelect={select}
          onViewChange={handleViewChange}
          onFollowEnd={stopFollowing}
          onWeatherStatus={setWeatherStatus}
        />
      </main>

      <div className="pointer-events-none absolute inset-x-3 bottom-6 top-3 z-20 flex flex-col gap-2 md:bottom-4 md:left-4 md:right-auto md:top-4 md:w-96">
        <SearchPanel
          feed={feed}
          flightsInView={inView}
          flights={filtered}
          filtersActive={activeFilterCount > 0}
          routeSearch={{
            ...routeSearch,
            // A new route takes over the map from whichever flight was open.
            setFrom: (airport) => {
              select(null);
              routeSearch.setFrom(airport);
            },
            setTo: (airport) => {
              select(null);
              routeSearch.setTo(airport);
            },
          }}
          selectedId={selectedId}
          settings={settings}
          open={listOpen}
          onOpenChange={setListOpen}
          onSelectFlight={selectAndShow}
          onClearFilters={() => setFilters(DEFAULT_FILTERS)}
          onHome={() => {
            select(null);
            setListOpen(false);
            routeSearch.clear();
            goTo([30, 15], isWide() ? 3 : 2);
          }}
        />
        {detailsOpen && !listOpen && (
          <section
            aria-label="Flight details"
            className="panel pointer-events-auto mt-auto flex min-h-0 flex-col overflow-hidden max-md:max-h-[65%]"
          >
            {selected ? (
              <FlightCard
                key={selected.id}
                flight={selected}
                signalLost={!liveFlight}
                details={details}
                loading={detailsLoading}
                route={route}
                track={track}
                settings={settings}
                isFollowing={following}
                onClose={closeCard}
                onCenter={() => mapRef.current?.focusFlight(selected)}
                onToggleFollow={() => setFollowing((on) => !on)}
                onOpenCockpit={() => setCockpitOpen(true)}
              />
            ) : (
              <MissingFlight id={selectedId} onClose={() => select(null)} />
            )}
          </section>
        )}
      </div>

      <div className={`pointer-events-none absolute right-3 top-[4.25rem] z-10 flex flex-col items-end gap-2 md:right-4 md:top-4 ${listOpen ? "max-md:hidden" : ""}`}>
        <FeedStatus feed={feed} count={airborneCount} refreshing={refreshing} onRefresh={refresh} />
        {showWeather && weatherStatus && (
          <p role="status" className="panel rounded-full! px-4 py-2 text-xs text-muted">
            {weatherStatus}
          </p>
        )}
      </div>

      {settings.colorByAltitude && (
        <div className="absolute bottom-7 right-20 z-10 max-lg:hidden">
          <AltitudeLegend settings={settings} />
        </div>
      )}

      <div className={`pointer-events-none absolute right-3 top-28 z-30 flex flex-col gap-2 max-md:static md:bottom-7 md:right-4 md:top-auto ${listOpen ? "max-md:hidden" : ""}`}>
        <div className="max-md:absolute max-md:right-3 max-md:top-[7.25rem] max-md:z-10">
          <MapTools
            listOpen={listOpen}
            onToggleList={() => setListOpen((open) => !open)}
            filters={filters}
            activeFilterCount={activeFilterCount}
            onFiltersChange={(change) => setFilters((current) => ({ ...current, ...change }))}
            countries={countries}
            matchCount={filtered.length}
            settings={settings}
            onSettingsChange={updateSettings}
            showWeather={showWeather}
            onToggleWeather={() => setShowWeather((shown) => !shown)}
            onGoTo={(center, zoom) => {
              setListOpen(false);
              goTo(center, zoom);
            }}
          />
        </div>
        <ZoomControls map={mapRef} />
      </div>

      {cockpitOpen && selected && (
        <CockpitHudModal
          flight={selected}
          settings={settings}
          onClose={() => setCockpitOpen(false)}
        />
      )}
    </div>
  );
}

function FeedStatus({
  feed,
  count,
  refreshing,
  onRefresh,
}: {
  feed: ReturnType<typeof useLiveFlights>["feed"];
  count: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  if (feed.snapshotAt === null) {
    return feed.failed ? (
      <div role="alert" className="panel pointer-events-auto max-w-72 p-4 text-sm">
        <p className="font-bold">Flights didn’t load</p>
        <p className="mt-1 text-muted">The position feed isn’t answering. The next try is automatic.</p>
        <button type="button" onClick={onRefresh} className="mt-3 h-9 rounded-full bg-sunk px-4 hover:bg-line">
          Try now
        </button>
      </div>
    ) : (
      <p role="status" className="panel rounded-full! px-4 py-2.5 text-sm text-muted">
        Loading flights…
      </p>
    );
  }

  const age = (now - feed.snapshotAt) / 1000;
  const delayed = feed.failed || feed.stale || age > 120;
  const updated = `Updated ${formatAge(age)}`;
  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={refreshing}
      title={`${updated}. Click to refresh.`}
      className="panel pointer-events-auto flex h-10 items-center gap-2 rounded-full! px-4 text-sm md:h-12"
    >
      <span className={`size-2 rounded-full ${delayed ? "bg-danger" : "bg-good"} ${refreshing ? "animate-pulse" : ""}`} />
      <span>
        <strong className="tabular-nums">{formatCount(count)}</strong> in the air
      </span>
      {feed.loaded < 1 ? (
        <span className="text-muted">{Math.round(feed.loaded * 100)}% loaded</span>
      ) : (
        delayed && <span className="text-danger">{updated}</span>
      )}
    </button>
  );
}

function ZoomControls({ map }: { map: React.RefObject<FlightMapHandle | null> }) {
  return (
    <div className="panel pointer-events-auto flex flex-col p-1 max-md:hidden">
      <ToolButton icon="plus" label="Zoom in" onClick={() => map.current?.zoomIn()} />
      <ToolButton icon="minus" label="Zoom out" onClick={() => map.current?.zoomOut()} />
      {document.fullscreenEnabled && (
        <ToolButton
          icon="expand"
          label="Full screen"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen();
          }}
        />
      )}
    </div>
  );
}
