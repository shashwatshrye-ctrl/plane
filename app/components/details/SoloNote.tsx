/** Says where all the other planes went while one is shown on its own. */
export default function SoloNote({ callsign, onLeave }: { callsign: string; onLeave: () => void }) {
  return (
    <div className="panel absolute left-3 top-3 z-10 flex items-center gap-3 py-1 pl-3 pr-1 text-sm md:left-95">
      <span>
        Only {callsign}
        <span className="text-muted max-lg:hidden">, drag to look around</span>
      </span>
      <button type="button" onClick={onLeave} className="button h-8!">
        Show all planes
      </button>
    </div>
  );
}
