"use client";

import dynamic from "next/dynamic";

// The 3D map needs a real browser window, so the dashboard never renders on the server.
const FlightDashboard = dynamic(() => import("./flight-dashboard"), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid h-dvh place-items-center text-sm text-muted">
      Loading the map…
    </div>
  ),
});

export default function Home() {
  return <FlightDashboard />;
}
