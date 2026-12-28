import GlobeOutline from "../map/GlobeOutline";
import { PlaneIcon } from "../ui/Icon";
import { VIEWS } from "./views";

/** The page's frame, sent with the HTML so something shows before any script runs. */
export default function LoadingPage() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface">
      <div className="flex h-14 shrink-0 items-center gap-6 border-b border-line px-3 md:px-5">
        <span className="flex items-center gap-2.5 text-base font-bold">
          <PlaneIcon className="size-5 text-accent" heading={45} />
          <span className="max-md:sr-only">Plane Tracker</span>
        </span>
        <span aria-hidden="true" className="flex text-sm text-muted max-md:hidden">
          {VIEWS.map(({ id, label }) => (
            <span key={id} className="px-3.5">{label}</span>
          ))}
        </span>
      </div>
      <div className="relative flex-1 bg-(--sea)">
        <GlobeOutline />
      </div>
      <div className="h-14 shrink-0 border-t border-line md:hidden" />
    </div>
  );
}
