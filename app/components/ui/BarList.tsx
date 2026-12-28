import { formatCount } from "../../lib/format";

export interface BarRow {
  label: string;
  total: number;
  color: string;
  selected: boolean;
  onSelect: () => void;
}

/** Totals as bars. Each row is a button that filters by it. */
export default function BarList({ title, rows }: { title: string; rows: BarRow[] }) {
  const most = Math.max(1, ...rows.map((row) => row.total));
  const picked = rows.some((row) => row.selected);
  return (
    <section className="mt-6">
      <h3 className="mb-1 text-sm font-bold">{title}</h3>
      <ul className="-mx-2 text-xs">
        {rows.map(({ label, total, color, selected, onSelect }) => (
          <li key={label}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={onSelect}
              className={`grid w-full grid-cols-[7rem_minmax(0,1fr)_2.5rem] items-center gap-2 px-2 py-2 text-left hover:bg-sunk aria-pressed:bg-sunk aria-pressed:font-bold ${picked && !selected ? "opacity-50 hover:opacity-100" : ""}`}
            >
              <span className="truncate" title={label}>{label}</span>
              <span className="h-2" style={{ width: `${(total / most) * 100}%`, backgroundColor: color }} />
              <span className="text-right tabular-nums text-muted">{formatCount(total)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
