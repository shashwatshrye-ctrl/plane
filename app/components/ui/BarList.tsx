import { formatCount } from "../../lib/format";

export default function BarList({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; total: number; color: string }[];
}) {
  const most = Math.max(1, ...rows.map((row) => row.total));
  return (
    <section className="mt-7">
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      <ul className="space-y-2 text-xs">
        {rows.map(({ label, total, color }) => (
          <li key={label} className="grid grid-cols-[7rem_minmax(0,1fr)_2.5rem] items-center gap-2">
            <span className="truncate" title={label}>{label}</span>
            <span className="h-2" style={{ width: `${(total / most) * 100}%`, backgroundColor: color }} />
            <span className="text-right tabular-nums text-muted">{formatCount(total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
