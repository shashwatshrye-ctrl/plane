"use client";

import { useEffect, useState } from "react";
import type { LiveFeed } from "../hooks/useLiveFlights";
import { formatAge, formatCount } from "../lib/format";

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

  if (feed.snapshotAt === null) {
    return feed.failed ? (
      <div role="alert" className="panel pointer-events-auto max-w-72 p-4 text-sm">
        <p className="font-bold">Flights didn’t load</p>
        <p className="mt-1 text-muted">The position feed isn’t answering. The next try is automatic.</p>
        <button type="button" onClick={onRefresh} className="mt-3 h-9 rounded-full bg-sunk px-4 hover:bg-line">
          Try now
        </button>
      </div>
    ) : (
      <p role="status" className="panel rounded-full! px-4 py-2.5 text-sm text-muted">
        Loading flights…
      </p>
    );
  }

  const age = (now - feed.snapshotAt) / 1000;
  const delayed = feed.failed || feed.stale || age > 120;
  const updated = `Updated ${formatAge(age)}`;
  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={refreshing}
      title={`${updated}. Click to refresh.`}
      className="panel pointer-events-auto flex h-10 items-center gap-2 rounded-full! px-4 text-sm md:h-12"
    >
      <span className={`size-2 rounded-full ${delayed ? "bg-danger" : "bg-good"} ${refreshing ? "animate-pulse" : ""}`} />
      <span>
        <strong className="tabular-nums">{formatCount(count)}</strong> in the air
      </span>
      {feed.loaded < 1 ? (
        <span className="text-muted">{Math.round(feed.loaded * 100)}% loaded</span>
      ) : (
        delayed && <span className="text-danger">{updated}</span>
      )}
    </button>
  );
}
