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
    <div className="grid shrink-0 grid-cols-4 gap-2 p-4">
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
      className="button px-0! aria-pressed:border-accent aria-pressed:text-accent"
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
      setResult("Copied");
    } catch {
      setResult("Failed");
    }
    setTimeout(() => setResult(null), 2_000);
  }

  return (
    <Action onClick={copy}>
      <span role="status">{result ?? "Copy link"}</span>
    </Action>
  );
}
