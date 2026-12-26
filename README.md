# Plane Tracker

A live air-traffic map built with Next.js, TypeScript, Leaflet and Tailwind CSS.

Live site: [planetrackig.vercel.app](https://planetrackig.vercel.app/)

## What it does

- Shows every aircraft in the live feed on one canvas map, moving smoothly between position reports
- Search by callsign, ICAO address, registration or country (press `/`)
- Flight deck: the flight drawn from the side between its two airports, with photo, aircraft type, live readings, follow mode and a cockpit view
- A list of the flights in view, and a traffic summary by altitude and country
- Filters for altitude, speed, country of registration, ground traffic and emergency squawks
- Rain radar, day, night and satellite themes, and a choice of units
- Shareable links to a single aircraft (`/?flight=<icao address>`)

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
| Positions and tracks when OpenSky is unreachable | [adsb.lol](https://adsb.lol) |
| Routes, aircraft types and photos | [adsbdb](https://www.adsbdb.com) |
| Rain radar | [RainViewer](https://www.rainviewer.com) |
| Map tiles | [Esri](https://www.esri.com) |

The server shares one cached snapshot between visitors and refreshes it about every 20 seconds, slowing down when the daily OpenSky allowance runs low. Open tabs pause while hidden. The adsb.lol fallback is regional: it covers major hubs plus the area you zoom into.

Routes come from a community database keyed by callsign, so they can be out of date. A route is hidden when the aircraft is nowhere near it.

## Scripts

- `npm run dev`: start the development server
- `npm run build`: create a production build
- `npm test`: run the unit tests
- `npm run lint`: run ESLint
