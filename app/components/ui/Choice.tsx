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
      <div className="field flex divide-x divide-line">
        {options.map(([option, name]) => (
          <label
            key={option}
            className="flex-1 cursor-pointer py-2 text-center text-muted hover:text-ink has-checked:bg-ink has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-accent"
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
