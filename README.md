# Plane Tracker

A live air-traffic map built with Next.js, TypeScript, MapLibre GL and Tailwind CSS.

Live site: [planetrackig.vercel.app](https://planetrackig.vercel.app/)

## What it does

- Shows every aircraft in the live feed as a small 3D model on a globe that flattens into a map as you zoom in. Planes sit above the ground by altitude, which is exaggerated so it can be seen
- Tilts and turns: use the 3D button, or drag with the right mouse button (two fingers on a phone)
- Click a plane to see it alone with its whole route, from origin to destination. The target button, or a click on the plane, follows it up close in 3D. The cross, a click on empty map or Esc goes back to all planes
- Draws the selected flight's track in the air at the altitudes it flew
- Search by callsign, ICAO address, registration, aircraft type or country (press `/`)
- Search by airport: everything flying between two airports, or from or to one
- Flight details: route, progress and time to landing, with photo, altitude chart, aircraft details and a cockpit view
- A sortable list of the flights in view with aircraft type and registration, and a traffic summary by altitude and country whose rows filter the map
- Filters for altitude, speed, country of registration, ground traffic and emergency squawks
- Rain radar, a dark or satellite map, and a choice of units
- Shareable links to a single aircraft (`/?flight=<icao address>`)

## Where things are

- `app/flight-dashboard.tsx` puts the page together
- `app/dashboard-loader.tsx` shows the page frame and starts loading the map; lists, airport search and cockpit load when opened
- `app/components/nav` navigation bar, phone tabs and the panel they open
- `app/components/search` flight search and airport search
- `app/components/lists` flight list and traffic summary
- `app/components/details` flight card, altitude chart and cockpit view
- `app/components/map` the map: `mapStyle.ts` is the look of the ground, `AircraftLayer.ts` draws the planes with WebGL, `planeModels.ts` builds their shapes, `routeView.ts` and `soloCamera.ts` place the camera for a single plane
- `app/components/tools` map buttons and their menus
- `app/components/ui` icons, sliders, switches and bars used in several places
- `app/hooks` live data, selection, filters and settings
- `app/lib` calculations, data sources and shared types
- `app/fonts` Space Grotesk, under the SIL Open Font License
- `app/api` the endpoints the page calls

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). It works without an account. For a larger daily request allowance, copy `.env.example` to `.env` and add an OpenSky API client:

```text
OPENSKY_CLIENT_ID=your-client-id
OPENSKY_CLIENT_SECRET=your-client-secret
```

`.env` is excluded from version control. Keep it private.

## Where the data comes from

| Data | Source |
| --- | --- |
| Positions and flown tracks | [OpenSky Network](https://opensky-network.org) |
| Positions on the live site | [adsb.fi](https://adsb.fi) |
| Tracks on the live site | [adsb.lol](https://adsb.lol) |
| Routes, aircraft types and photos | [adsbdb](https://www.adsbdb.com) |
| Routes for airport search | [Virtual Radar Server](https://github.com/vradarserver/standing-data), packed by adsb.lol |
| Rain radar | [RainViewer](https://www.rainviewer.com) |
| Map | [OpenFreeMap](https://openfreemap.org), from [OpenStreetMap](https://www.openstreetmap.org/copyright) data |
| Hill shading | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) |
| Satellite pictures | [Esri](https://www.esri.com) |

OpenSky sends the whole world in one answer. The server shares one snapshot between visitors for about 20 seconds, and for longer when the daily allowance runs low. Open tabs pause while hidden.

OpenSky does not answer Vercel's servers, so the live site uses adsb.fi, which allows one 250 nm circle a second. The browser collects 20 groups of circles, busiest first, and Vercel's cache shares each group between visitors. When nobody has visited for a few minutes, the first full load takes about two minutes. adsb.fi data is for personal, non-commercial use.

Routes come from a community database keyed by callsign, so they can be out of date. A route is hidden when the aircraft is nowhere near it.

## Scripts

- `npm run dev`: start the development server
- `npm run build`: create a production build
- `npm test`: run the unit tests
- `npm run lint`: run ESLint
