export default function Slider({
  label,
  shown,
  onChange,
  ...range
}: {
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex justify-between">
        {label}
        <span className="text-xs tabular-nums text-muted">{shown}</span>
      </span>
      <input
        type="range"
        {...range}
        aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))}
        className="block w-full cursor-pointer accent-accent"
      />
    </label>
  );
}
