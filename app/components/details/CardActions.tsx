"use client";

import { useState, type ReactNode } from "react";

interface CardActionsProps {
  flightId: string;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onCenter: () => void;
  onOpenCockpit: () => void;
}

export default function CardActions({
  flightId,
  isFollowing,
  onToggleFollow,
  onCenter,
  onOpenCockpit,
}: CardActionsProps) {
  return (
    <div className="mt-4 flex gap-1.5">
      <Action onClick={onToggleFollow} pressed={isFollowing}>
        {isFollowing ? "Following" : "Follow"}
      </Action>
      <Action onClick={onCenter}>Centre</Action>
      <Action onClick={onOpenCockpit}>Cockpit</Action>
      <CopyLink flightId={flightId} />
    </div>
  );
}

function Action({
  pressed,
  onClick,
  children,
}: {
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="h-9 flex-auto whitespace-nowrap rounded-full bg-sunk px-2.5 text-sm hover:bg-line aria-pressed:bg-ink aria-pressed:text-surface"
    >
      {children}
    </button>
  );
}

function CopyLink({ flightId }: { flightId: string }) {
  const [result, setResult] = useState<string | null>(null);

  async function copy() {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ flight: flightId }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      setResult("Link copied");
    } catch {
      setResult("Couldn’t copy");
    }
    setTimeout(() => setResult(null), 2_000);
  }

  return (
    <Action onClick={copy}>
      <span role="status">{result ?? "Copy link"}</span>
    </Action>
  );
}
