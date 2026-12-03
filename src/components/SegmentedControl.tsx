"use client";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  columns?: 2 | 3 | 4;
  error?: string;
  errorId?: string;
}

const GRID_COLUMNS: Record<2 | 3 | 4, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
};

/**
 * Mobile-first segmented radio group with >=44px touch targets and visible focus rings.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  columns = 2,
  error,
  errorId,
}: SegmentedControlProps<T>) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-fg">{label}</span>
      </div>
      <div
        role="radiogroup"
        aria-label={label}
        aria-describedby={error && errorId ? errorId : undefined}
        className={`grid ${GRID_COLUMNS[columns]} gap-2`}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-11 min-w-0 rounded-xl border px-2.5 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg ${
                selected
                  ? "border-fg bg-fg text-bg font-semibold"
                  : "border-line bg-raised text-fg hover:border-muted"
              }`}
            >
              <span className="block truncate text-sm leading-tight">
                {option.label}
              </span>
              {option.sublabel ? (
                <span
                  className={`mt-0.5 block truncate text-xs leading-tight ${
                    selected ? "text-bg/70" : "text-muted"
                  }`}
                >
                  {option.sublabel}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="text-sm font-bold text-danger break-words">
          {error}
        </p>
      ) : null}
    </div>
  );
}
