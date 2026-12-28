import { preconnect, preload } from "react-dom";
import DashboardLoader from "./dashboard-loader";

const FETCH = { as: "fetch", crossOrigin: "anonymous" } as const;

export default function Home() {
  // The browser starts on these while the scripts are still on their way.
  preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
  preload("/api/aircraft", FETCH);
  // On Vercel flights come region by region, busiest first; see lib/feed.ts.
  if (process.env.VERCEL) preload("/api/aircraft/region/0", FETCH);
  return <DashboardLoader />;
}
