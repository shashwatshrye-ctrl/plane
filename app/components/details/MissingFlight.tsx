/** Shown for a shared link whose aircraft is not flying right now. */
export default function MissingFlight({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <div className="p-4 text-sm">
      <h2 className="text-base font-bold">This aircraft isn’t in the live feed</h2>
      <p className="mt-1 max-w-prose text-muted">
        {id.toUpperCase()} has landed or is out of coverage. Leave this page open and its details
        appear here once it is tracked again.
      </p>
      <button type="button" onClick={onClose} className="button mt-4">
        Back to the map
      </button>
    </div>
  );
}
