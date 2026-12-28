/** Holds the globe's place until the map is ready to draw. */
export default function GlobeOutline() {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center">
      <div className="aspect-square w-[min(94vw,calc((100dvh-3.5rem)*0.89))] rounded-full bg-[#111a21]" />
      <span className="sr-only">Loading the map</span>
    </div>
  );
}
