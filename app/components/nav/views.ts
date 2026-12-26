import type { IconName } from "../ui/Icon";

/** The panels the navigation opens. With none open, only the map shows. */
export type View = "flights" | "airports" | "traffic";

export const VIEWS: { id: View; label: string; icon: IconName }[] = [
  { id: "flights", label: "Flights", icon: "list" },
  { id: "airports", label: "Airports", icon: "route" },
  { id: "traffic", label: "Traffic", icon: "chart" },
];

export const VIEW_PANEL_ID = "view-panel";
