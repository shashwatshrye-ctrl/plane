import type { ReactNode } from "react";

/** Picks one of a few options, all visible at once. */
export default function Choice<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [Value, ReactNode][];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-muted">{label}</legend>
      <div className="field flex p-1">
        {options.map(([option, name]) => (
          <label
            key={option}
            className="flex-1 cursor-pointer rounded-lg py-1.5 text-center text-muted hover:text-ink has-checked:bg-surface has-checked:font-bold has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={label}
              className="sr-only"
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
