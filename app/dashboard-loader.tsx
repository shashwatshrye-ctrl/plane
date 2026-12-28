"use client";

import dynamic from "next/dynamic";
import LoadingPage from "./components/nav/LoadingPage";

// The page depends on the browser's window, so it never renders on the server.
const FlightDashboard = dynamic(() => import("./flight-dashboard"), {
  ssr: false,
  loading: LoadingPage,
});

// The map library is the largest file: fetch it alongside the page, not after it.
if (typeof window !== "undefined") void import("./components/map/FlightMap");

export default FlightDashboard;
