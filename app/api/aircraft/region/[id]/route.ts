import { getRegion } from "../../../../lib/feed";
import { REGIONS } from "../../../../lib/regions";

/** Circles are fetched about a second apart, and requests can queue up. */
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const index = /^\d{1,2}$/.test(id) ? Number(id) : -1;
  if (!REGIONS[index]) return Response.json({ error: "No such region." }, { status: 404 });

  const region = await getRegion(index);
  if (!region) {
    return Response.json(
      { error: "The aircraft data source is not answering right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  // The CDN keeps one copy for every visitor, which is what makes sweeping the
  // world possible at one upstream request a second.
  return Response.json(region, {
    headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=240" },
  });
}
