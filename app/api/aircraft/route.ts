import type { NextRequest } from "next/server";
import { getFeed, type View } from "../../lib/feed";

/** Reads the visible map area; only the regional fallback feed needs it. */
function readView(params: URLSearchParams): View | null {
  if (!params.has("lat") || !params.has("lon")) return null;
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const zoom = Number(params.get("zoom") ?? 0);
  if (![lat, lon, zoom].every(Number.isFinite)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon, zoom };
}

export async function GET(request: NextRequest) {
  const feed = await getFeed(readView(request.nextUrl.searchParams));
  if (!feed) {
    return Response.json(
      { error: "No aircraft data source is answering right now." },
      { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } },
    );
  }
  return Response.json(feed, { headers: { "Cache-Control": "no-store" } });
}
