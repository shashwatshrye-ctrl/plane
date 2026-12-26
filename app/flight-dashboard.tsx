"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CockpitHudModal from "./components/CockpitHudModal";
import FlightDeck, { MissingFlight } from "./components/FlightDeck";
import FlightMap, { type FlightMapHandle, type ViewState } from "./components/FlightMap";
import { Icon, type IconName } from "./components/Icon";
import MapTools, { AltitudeLegend } from "./components/MapTools";
import Sidebar from "./components/Sidebar";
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
    if (id === null) setCockpitOpen(false);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("flight", id);
    else url.searchParams.delete("flight");
    window.history.replaceState(null, "", url);
  }, []);

  /** Selecting from a list also moves the map; clicking the map does not. */
  const selectAndShow = useCallback(
    (flight: Flight) => {
      select(flight.id);
      setListOpen(false);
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
  const stopFollowing = useCallback(() => setFollowing(false), []);

  return (
    <div
      data-theme={settings.mapType === "light" ? "day" : "night"}
      className="relative flex h-dvh flex-col overflow-hidden bg-surface text-ink md:flex-row"
    >
      <h1 className="sr-only">Plane Tracker</h1>
      <Sidebar
        feed={feed}
        airborneCount={airborneCount}
        flightsInView={inView}
        flights={filtered}
        filtersActive={activeFilterCount > 0}
        routeSearch={routeSearch}
        selectedId={selectedId}
        settings={settings}
        refreshing={refreshing}
        open={listOpen}
        onOpenChange={setListOpen}
        onRefresh={refresh}
        onSelectFlight={selectAndShow}
        onClearFilters={() => setFilters(DEFAULT_FILTERS)}
        onHome={() => {
          select(null);
          goTo([30, 15], isWide() ? 3 : 2);
        }}
      />

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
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
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 pb-7">
            <Notice feed={feed} onRetry={refresh} />
            <div className="mt-auto flex items-end justify-between gap-3">
              <div className="space-y-2 max-md:invisible">
                {showWeather && weatherStatus && (
                  <p role="status" className="panel w-fit px-2.5 py-1 text-xs text-muted">
                    {weatherStatus}
                  </p>
                )}
                {settings.colorByAltitude && <AltitudeLegend settings={settings} />}
              </div>
              <MapControls map={mapRef} />
            </div>
          </div>
        </div>

        {detailsOpen && (
          <section
            aria-label="Flight details"
            className="z-10 flex shrink-0 flex-col border-t border-line bg-surface max-xl:h-[46%] xl:h-68"
          >
            {selected ? (
              <FlightDeck
                key={selected.id}
                flight={selected}
                signalLost={!liveFlight}
                details={details}
                loading={detailsLoading}
                route={route}
                track={track}
                settings={settings}
                isFollowing={following}
                onClose={() => select(null)}
                onCenter={() => mapRef.current?.focusFlight(selected)}
                onToggleFollow={() => setFollowing((on) => !on)}
                onOpenCockpit={() => setCockpitOpen(true)}
              />
            ) : (
              <MissingFlight id={selectedId} onClose={() => select(null)} />
            )}
          </section>
        )}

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
      </main>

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

function Notice({
  feed,
  onRetry,
}: {
  feed: ReturnType<typeof useLiveFlights>["feed"];
  onRetry: () => void;
}) {
  if (feed.failed && feed.snapshotAt === null) {
    return (
      <div role="alert" className="panel pointer-events-auto mx-auto max-w-sm px-4 py-3 text-sm md:mt-12">
        <p className="font-bold">Live flights could not be loaded</p>
        <p className="mt-0.5 text-muted">The data source isn’t answering. Trying again automatically.</p>
        <button type="button" onClick={onRetry} className="mt-2 font-bold underline underline-offset-2 hover:no-underline">
          Try now
        </button>
      </div>
    );
  }
  return null;
}

function MapControls({ map }: { map: React.RefObject<FlightMapHandle | null> }) {
  const buttons: [IconName, string, () => void][] = [
    ["plus", "Zoom in", () => map.current?.zoomIn()],
    ["minus", "Zoom out", () => map.current?.zoomOut()],
  ];
  if (document.fullscreenEnabled) {
    buttons.push([
      "expand",
      "Full screen",
      () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      },
    ]);
  }
  return (
    <div className="panel pointer-events-auto flex flex-col divide-y divide-line overflow-hidden max-md:mb-1">
      {buttons.map(([icon, label, onClick]) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          aria-label={label}
          title={label}
          className="grid size-10 place-items-center -outline-offset-2 hover:bg-sunk"
        >
          <Icon name={icon} />
        </button>
      ))}
    </div>
  );
}
