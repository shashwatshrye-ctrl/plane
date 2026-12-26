import { connection } from "next/server";
import { getRouteBook } from "../../lib/routes";

export const maxDuration = 60;

export async function GET() {
  // Without this the list would be fetched once, at build time.
  await connection();
  try {
    const { airports } = await getRouteBook();
    return Response.json(airports, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    console.warn("Route data failed:", String(error));
    return Response.json(
      { error: "The airport list is not available right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
