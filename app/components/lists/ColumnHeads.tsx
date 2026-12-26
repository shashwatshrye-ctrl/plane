import type { Settings } from "../../lib/types";
import { COLUMNS, SORTS, type SortKey } from "./columns";

/** Names the columns and their units; without `onSort` they are plain labels. */
export default function ColumnHeads({
  settings,
  sort,
  reversed = false,
  onSort,
}: {
  settings: Settings;
  sort?: SortKey;
  reversed?: boolean;
  onSort?: (key: SortKey) => void;
}) {
  const units: Partial<Record<SortKey, string>> = {
    altitude: settings.altitudeUnit,
    speed: settings.speedUnit,
  };
  return (
    <div role="group" aria-label="Columns" className={`${COLUMNS} mx-2 border-b border-line pr-5 text-xs`}>
      {(Object.keys(SORTS) as SortKey[]).map((key) => {
        const alphabetical = key === "callsign" || key === "aircraft";
        return (
          <button
            key={key}
            type="button"
            disabled={!onSort}
            aria-pressed={onSort && sort === key}
            onClick={() => onSort?.(key)}
            className={`whitespace-nowrap py-1.5 leading-tight text-muted enabled:hover:text-ink aria-pressed:font-bold aria-pressed:text-ink ${
              alphabetical ? "text-left" : "text-right"
            } ${key === "callsign" ? "col-start-2" : ""}`}
          >
            {SORTS[key].label}
            <span className="block font-normal text-muted">
              {units[key]}
              {onSort && sort === key && (
                <span aria-hidden="true" className="text-ink"> {reversed === alphabetical ? "↓" : "↑"}</span>
              )}
              &nbsp;
            </span>
          </button>
        );
      })}
    </div>
  );
}
