"use client";

import { useEffect, useState } from "react";
import type { LiveFeed } from "../../hooks/useLiveFlights";
import { formatAge, formatCount } from "../../lib/format";

/** How many aircraft are flying and how fresh that is. Click to refresh. */
export default function FeedStatus({
  feed,
  count,
  refreshing,
  onRefresh,
}: {
  feed: LiveFeed;
  count: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  if (feed.snapshotAt === null && !feed.failed) {
    return <p role="status" className="shrink-0 text-sm text-muted">Loading…</p>;
  }

  const age = feed.snapshotAt === null ? null : (now - feed.snapshotAt) / 1000;
  const delayed = feed.failed || feed.stale || age === null || age > 120;
  const updated = age === null ? "No flight data" : `Updated ${formatAge(age)}`;
  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={refreshing}
      title={`${updated}. Click to refresh.`}
      className="flex h-9 shrink-0 items-center gap-2 rounded-lg text-sm"
    >
      <span
        className={`size-2 rounded-full ${delayed ? "bg-danger" : "bg-good"} ${refreshing ? "animate-pulse" : ""}`}
      />
      {age === null ? (
        <span className="text-danger">No data, retry</span>
      ) : (
        <span>
          <strong className="tabular-nums">{formatCount(count)}</strong>
          <span className="max-lg:sr-only"> in the air</span>
          {delayed && <span className="text-danger max-lg:sr-only"> ({updated.toLowerCase()})</span>}
        </span>
      )}
    </button>
  );
}
