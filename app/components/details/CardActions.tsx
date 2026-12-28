"use client";

import { useState, type ComponentProps } from "react";

interface CardActionsProps {
  flightId: string;
  onOpenCockpit: () => void;
}

export default function CardActions({
  flightId,
  onOpenCockpit,
}: CardActionsProps) {
  return (
    <div className="flex shrink-0 gap-5 border-t border-line px-4 py-2">
      <Action onClick={onOpenCockpit}>Cockpit</Action>
      <CopyLink flightId={flightId} />
    </div>
  );
}

function Action(props: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="py-2 text-sm text-muted hover:text-ink"
    />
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
