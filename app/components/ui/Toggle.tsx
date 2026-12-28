export default function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-sm bg-line transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-[2px] before:bg-muted before:transition-transform checked:bg-accent checked:before:bg-surface checked:before:translate-x-4"
      />
    </label>
  );
}
