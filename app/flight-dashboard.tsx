"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import FlightCard from "./components/details/FlightCard";
import SoloNote from "./components/details/SoloNote";
import MissingFlight from "./components/details/MissingFlight";
import FlightsInView from "./components/lists/FlightsInView";
import type { CameraAngle, FlightMapHandle, ViewState } from "./components/map/FlightMap";
import GlobeOutline from "./components/map/GlobeOutline";
import BottomTabs from "./components/nav/BottomTabs";
import NavBar from "./components/nav/NavBar";
import ViewPanel from "./components/nav/ViewPanel";
import type { View } from "./components/nav/views";
import RouteChip from "./components/search/RouteChip";
import AltitudeLegend from "./components/tools/AltitudeLegend";
import CameraControls from "./components/tools/CameraControls";
import MapTools from "./components/tools/MapTools";
import { useFilters } from "./hooks/useFilters";
import { useLiveFlights, type MapView } from "./hooks/useLiveFlights";
import { useRouteSearch } from "./hooks/useRouteSearch";
import { useSelectedFlight } from "./hooks/useSelectedFlight";
import { useSettings } from "./hooks/useSettings";
import { useVisibleFlights } from "./hooks/useVisibleFlights";
import { countAirborne, countByCountry } from "./lib/aircraft";
import type { LatLng } from "./lib/geo";
import type { Flight } from "./lib/types";

// Each of these arrives in its own file; the last three only when opened.
const FlightMap = lazy(() => import("./components/map/FlightMap"));
const CockpitHudModal = lazy(() => import("./components/details/CockpitHudModal"));
const RouteSearch = lazy(() => import("./components/search/RouteSearch"));
const TrafficSummary = lazy(() => import("./components/lists/TrafficSummary"));

export default function FlightDashboard() {
  const mapRef = useRef<FlightMapHandle>(null);
  const viewRef = useRef<MapView | null>(null);
  const [viewport, setViewport] = useState<ViewState | null>(null);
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
    bounds: viewport?.bounds ?? null,
  });
  const airborne = useMemo(() => countAirborne(feed.flights), [feed.flights]);
  const countries = useMemo(() => countByCountry(feed.flights), [feed.flights]);

  const [view, setView] = useState<View | null>(null);
  /** The panel a flight was picked from; closing the flight goes back there. */
  const [returnTo, setReturnTo] = useState<View | null>(null);
  /** The selected flight is shown alone in 3D, with the camera flying along. */
  const [following, setFollowing] = useState(selectedId !== null);
  const [angle, setAngle] = useState<CameraAngle>({ bearing: 0, tilted: false });
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<string | null>(null);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setFollowing(id !== null);
    setReturnTo(null);
    if (id === null) setCockpitOpen(false);
    else setView(null);
  }, [setSelected]);

  /** Remembers the open list, so closing the flight brings it back. */
  const selectAndShow = useCallback(
    (flight: Flight) => {
      select(flight.id);
      setReturnTo(view);
    },
    [select, view],
  );

  const goTo = useCallback((center: LatLng, zoom: number) => {
    setFollowing(false);
    mapRef.current?.goTo(center, zoom);
  }, []);

  const showWorld = () => {
    setFollowing(false);
    mapRef.current?.showWorld();
  };

  const { from, to } = routeSearch;
  useEffect(() => {
    if (!from || !to) return;
    mapRef.current?.showBoth([from.latitude, from.longitude], [to.latitude, to.longitude]);
  }, [from, to]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || cockpitOpen) return;
      if (view) setView(null);
      else select(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [select, cockpitOpen, view]);

  const handleViewChange = useCallback((next: ViewState) => {
    viewRef.current = { ...next.center, zoom: next.zoom };
    setViewport(next);
  }, []);
  const goHome = () => {
    select(null);
    setView(null);
    routeSearch.clear();
    showWorld();
  };
  const closeCard = () => {
    select(null);
    setView(returnTo);
  };
  const alone = following && selection.isLive;

  const showCard = !view && (selected !== null || selection.missing);
  const covered = view !== null || showCard;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-ink">
      <NavBar
        view={view}
        onViewChange={setView}
        onHome={goHome}
        feed={feed}
        airborne={airborne}
        refreshing={refreshing}
        onRefresh={refresh}
        settings={settings}
        onSelectFlight={selectAndShow}
      />

      <main className="relative min-h-0 flex-1 bg-(--sea)">
        <h1 className="sr-only">Live flight map</h1>
        <Suspense fallback={<GlobeOutline />}>
          <FlightMap
            ref={mapRef}
            flights={onMap}
            selectedId={selectedId}
            overlay={selection.overlay}
            settings={settings}
            showWeather={showWeather}
            following={alone}
            covered={covered}
            onSelect={select}
            onAngleChange={setAngle}
            onViewChange={handleViewChange}
            onWeatherStatus={setWeatherStatus}
          />
        </Suspense>

        {alone && !view && (
          <SoloNote callsign={selected!.callsign} onLeave={() => setFollowing(false)} />
        )}

        <div className="md:absolute md:right-3 md:top-3 md:z-10 md:space-y-2">
          <MapTools
            filters={filters}
            activeFilterCount={activeCount}
            onFiltersChange={changeFilters}
            countries={countries}
            matchCount={matching.length}
            settings={settings}
            onSettingsChange={updateSettings}
            showWeather={showWeather}
            onToggleWeather={() => setShowWeather((shown) => !shown)}
            onGoTo={goTo}
            onShowWorld={showWorld}
          />
          <CameraControls map={mapRef} angle={angle} />
        </div>
        {settings.colorByAltitude && (
          <div className="absolute bottom-7 right-3 z-10 max-lg:hidden">
            <AltitudeLegend settings={settings} />
          </div>
        )}
        {showWeather && weatherStatus && (
          <p role="status" className="panel absolute bottom-7 left-3 z-10 px-3 py-2 text-xs text-muted md:bottom-auto md:left-auto md:right-16 md:top-3">
            {weatherStatus}
          </p>
        )}

        {!view && !alone && routeSearch.active && (
          <div className={`absolute left-3 top-3 z-10 max-w-[calc(100%-5rem)] ${covered ? "md:left-95" : ""}`}>
            <RouteChip search={routeSearch} onOpen={() => setView("airports")} />
          </div>
        )}

        {/* Docked to the left edge; on phones a sheet at the bottom, or full screen for lists. */}
        <div
          className={`pointer-events-none absolute inset-0 z-20 flex flex-col md:right-auto md:w-92 md:border-r md:border-line ${covered ? "" : "hidden"}`}
        >
          {view && (
            <ViewPanel
              view={view}
              count={view === "flights" ? inView.length : undefined}
              onClose={() => setView(null)}
            >
              <Suspense>
                {view === "flights" && (
                  <FlightsInView
                    flights={inView}
                    loading={feed.snapshotAt === null}
                    filtersActive={activeCount > 0}
                    selectedId={selectedId}
                    settings={settings}
                    onSelectFlight={selectAndShow}
                    onClearFilters={clearFilters}
                  />
                )}
                {view === "airports" && (
                  <RouteSearch
                    search={routeSearch}
                    settings={settings}
                    selectedId={selectedId}
                    complete={feed.loaded === 1}
                    // A new route takes over the map from whichever flight was open.
                    onAirportChange={() => select(null)}
                    onSelectFlight={selectAndShow}
                  />
                )}
                {view === "traffic" && (
                  <TrafficSummary flights={matching} filtersActive={activeCount > 0} settings={settings} />
                )}
              </Suspense>
            </ViewPanel>
          )}
          {showCard && (
            <section
              aria-label="Flight details"
              className="pointer-events-auto flex min-h-0 flex-col bg-surface max-md:mt-auto max-md:max-h-[72%] max-md:border-t max-md:border-line md:flex-1"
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
                  isFollowing={alone}
                  onClose={closeCard}
                  onCenter={() => {
                    setFollowing(false);
                    mapRef.current?.focusFlight(selected);
                  }}
                  onToggleFollow={() => setFollowing((on) => !on)}
                  onOpenCockpit={() => setCockpitOpen(true)}
                />
              ) : (
                <MissingFlight id={selectedId!} onClose={() => select(null)} />
              )}
            </section>
          )}
        </div>
      </main>

      <BottomTabs view={view} onViewChange={setView} />

      {cockpitOpen && selected && (
        <Suspense>
          <CockpitHudModal
            flight={selected}
            settings={settings}
            onClose={() => setCockpitOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
