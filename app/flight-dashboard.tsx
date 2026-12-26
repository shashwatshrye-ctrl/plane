"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CockpitHudModal from "./components/CockpitHudModal";
import FeedStatus from "./components/FeedStatus";
import FlightCard, { MissingFlight } from "./components/FlightCard";
import FlightMap, { type FlightMapHandle, type ViewState } from "./components/FlightMap";
import MapTools, { AltitudeLegend } from "./components/MapTools";
import SearchPanel from "./components/SearchPanel";
import type { Flight } from "./components/types";
import ZoomControls from "./components/ZoomControls";
import { useFilters } from "./hooks/useFilters";
import { useLiveFlights, type MapView } from "./hooks/useLiveFlights";
import { useRouteSearch } from "./hooks/useRouteSearch";
import { useSelectedFlight } from "./hooks/useSelectedFlight";
import { useSettings } from "./hooks/useSettings";
import { useVisibleFlights } from "./hooks/useVisibleFlights";
import { countAirborne, countByCountry } from "./lib/aircraft";
import type { LatLng } from "./lib/geo";

const isWide = () => window.matchMedia("(min-width: 48rem)").matches;

export default function FlightDashboard() {
  const mapRef = useRef<FlightMapHandle>(null);
  const viewRef = useRef<MapView | null>(null);
  const [view, setView] = useState<ViewState | null>(null);
  const { feed, refreshing, refresh } = useLiveFlights(viewRef);
  const [settings, updateSettings] = useSettings();

  const selection = useSelectedFlight(feed);
  const { flight: selected, id: selectedId, setSelected } = selection;
  const routeSearch = useRouteSearch(feed.flights);
  const { filters, change: changeFilters, clear: clearFilters, activeCount } = useFilters();
  const { matching, onMap, inView } = useVisibleFlights({
    flights: feed.flights,
    filters,
    routeSearch,
    selected,
    bounds: view?.bounds ?? null,
  });
  const airborne = useMemo(() => countAirborne(feed.flights), [feed.flights]);
  const countries = useMemo(() => countByCountry(feed.flights), [feed.flights]);

  const [listOpen, setListOpen] = useState(false);
  /** The flight was picked from the list, so closing it goes back there. */
  const [fromList, setFromList] = useState(false);
  const [following, setFollowing] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setFollowing(false);
    setFromList(false);
    if (id === null) setCockpitOpen(false);
    else setListOpen(false);
  }, [setSelected]);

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
          overlay={selection.overlay}
          settings={settings}
          showWeather={showWeather}
          following={following && selection.isLive}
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
          flights={matching}
          filtersActive={activeCount > 0}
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
          onClearFilters={clearFilters}
          onHome={() => {
            select(null);
            setListOpen(false);
            routeSearch.clear();
            goTo([30, 15], isWide() ? 3 : 2);
          }}
        />
        {(selected || selection.missing) && !listOpen && (
          <section
            aria-label="Flight details"
            className="panel pointer-events-auto mt-auto flex min-h-0 flex-col overflow-hidden max-md:max-h-[65%]"
          >
            {selected ? (
              <FlightCard
                key={selected.id}
                flight={selected}
                signalLost={!selection.isLive}
                details={selection.details}
                loading={selection.loading}
                route={selection.route}
                track={selection.track}
                settings={settings}
                isFollowing={following}
                onClose={closeCard}
                onCenter={() => mapRef.current?.focusFlight(selected)}
                onToggleFollow={() => setFollowing((on) => !on)}
                onOpenCockpit={() => setCockpitOpen(true)}
              />
            ) : (
              <MissingFlight id={selectedId!} onClose={() => select(null)} />
            )}
          </section>
        )}
      </div>

      <div className={`pointer-events-none absolute right-3 top-[4.25rem] z-10 flex flex-col items-end gap-2 md:right-4 md:top-4 ${listOpen ? "max-md:hidden" : ""}`}>
        <FeedStatus feed={feed} count={airborne} refreshing={refreshing} onRefresh={refresh} />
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
            activeFilterCount={activeCount}
            onFiltersChange={changeFilters}
            countries={countries}
            matchCount={matching.length}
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
