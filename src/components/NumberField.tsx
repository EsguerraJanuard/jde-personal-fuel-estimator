"use client";

interface NumberFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit: string;
  placeholder?: string;
  hint?: string;
  error?: string;
}

/**
 * Decimal text input field (>=16px font to prevent iOS Safari focus zoom) with unit suffix and inline error.
 * Only digits, periods and commas are accepted.
 */
export function NumberField({
  id,
  label,
  value,
  onChange,
  unit,
  placeholder,
  hint,
  error,
}: NumberFieldProps) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-fg">
        {label}
      </label>
      <div
        className={`flex min-h-12 min-w-0 items-center rounded-xl border bg-raised px-3 transition-colors focus-within:ring-2 focus-within:ring-fg ${
          error
            ? "border-danger focus-within:border-danger"
            : "border-line focus-within:border-fg"
        }`}
      >
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/[^0-9.,]/g, ""))
          }
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="h-12 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-muted focus:outline-none"
        />
        <span className="ml-2 shrink-0 text-sm font-medium text-muted">
          {unit}
        </span>
      </div>
      {hint && !error ? (
        <p id={hintId} className="text-xs text-muted break-words">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-bold text-danger break-words">
          {error}
        </p>
      ) : null}
    </div>
  );
}
