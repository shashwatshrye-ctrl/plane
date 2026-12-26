"use client";

import { useCallback, useState } from "react";
import { DEFAULT_FILTERS, type Filters } from "../components/types";

export function useFilters() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const change = useCallback(
    (update: Partial<Filters>) => setFilters((current) => ({ ...current, ...update })),
    [],
  );
  const clear = useCallback(() => setFilters(DEFAULT_FILTERS), []);
  const activeCount = (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).filter(
    (key) => filters[key] !== DEFAULT_FILTERS[key],
  ).length;
  return { filters, change, clear, activeCount };
}
