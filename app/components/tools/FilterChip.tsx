import { formatCount } from "../../lib/format";

/** Says which planes the filters leave on the map, and brings the others back. */
export default function FilterChip({
  label,
  count,
  onClear,
}: {
  label: string;
  count: number;
  onClear: () => void;
}) {
  return (
    <div className="panel flex h-11 items-center gap-3 pl-3 pr-1 text-sm">
      <span role="status" className="min-w-0 truncate">
        <strong>{label}</strong>
        <span className="ml-2 text-muted">{formatCount(count)}</span>
      </span>
      <button type="button" onClick={onClear} className="button h-9! shrink-0">
        Show all planes
      </button>
    </div>
  );
}
