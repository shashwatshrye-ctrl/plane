import { connection } from "next/server";
import { getFeed } from "../../lib/feed";

export async function GET() {
  await connection(); // Without this the feed would be frozen at build time.
  return Response.json(await getFeed(), { headers: { "Cache-Control": "no-store" } });
}
