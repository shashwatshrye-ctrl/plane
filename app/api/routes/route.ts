import type { NextRequest } from "next/server";
import { findRoutes, getRouteBook } from "../../lib/routes";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  const codes = [from, to].filter((code) => code !== null);
  if (codes.length === 0 || !codes.every((code) => /^[A-Z0-9]{3,4}$/.test(code))) {
    return Response.json({ error: "from and to must be airport codes." }, { status: 400 });
  }
  try {
    const { routes } = await getRouteBook();
    return Response.json(findRoutes(routes, from, to), {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    console.warn("Route data failed:", String(error));
    return Response.json(
      { error: "Routes are not available right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
