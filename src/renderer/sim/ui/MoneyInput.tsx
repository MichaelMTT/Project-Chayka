import { useState } from "react";
import { clamp, dollars, parseMoney } from "../franchise/core.mts";

const stops = [
  775_000, 1e6, 1.5e6, 2.5e6, 3.5e6, 5e6, 6.5e6, 8.5e6, 10e6, 12e6, 14e6, 16e6, 18e6, 20e6,
];
/** A salary with separators. Takes "$2,500,000", "2500000", "2.5M" or "850k", typed or pasted. */
export function MoneyInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const typed = text === null ? value : parseMoney(text);
  const wrong =
    typed === null
      ? "Enter an amount such as $2,500,000 or 2.5M."
      : typed < min
        ? `The least is ${dollars(min)}.`
        : typed > max
          ? `The most is ${dollars(max)}.`
          : "";
  const move = (by: number) => {
    setText(null);
    onChange(clamp(Math.round((value + by) / 25000) * 25000, min, max));
  };
  return (
    <div className="fx-money">
      <button
        type="button"
        aria-label={`${label}: $100,000 less`}
        disabled={value <= min}
        onClick={() => move(-100_000)}
      >
        −
      </button>
      <input
        aria-label={label}
        aria-invalid={!!wrong || undefined}
        inputMode="decimal"
        value={text ?? dollars(value)}
        onFocus={(e) => e.target.select()}
        ref={(el) => el?.setCustomValidity(wrong)}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseMoney(e.target.value);
          if (v !== null) onChange(v);
        }}
        onBlur={() => typed !== null && setText(null)}
        onKeyDown={(e) => {
          const by = { ArrowUp: 25_000, ArrowDown: -25_000 }[e.key];
          if (!by) return;
          e.preventDefault();
          move(by * (e.shiftKey ? 10 : 1));
        }}
      />
      <button
        type="button"
        aria-label={`${label}: $100,000 more`}
        disabled={value >= max}
        onClick={() => move(100_000)}
      >
        +
      </button>
      <select
        aria-label={`${label}: common amounts`}
        value=""
        onChange={(e) => {
          setText(null);
          onChange(+e.target.value);
        }}
      >
        <option value="">Amounts</option>
        {[
          ...new Set([
            min,
            ...(label === "AHL salary"
              ? [
                  75_000, 85_000, 87_500, 90_000, 100_000, 125_000, 150_000, 200_000, 250_000,
                  350_000, 500_000,
                ]
              : stops),
            max,
          ]),
        ]
          .filter((v) => v >= min && v <= max)
          .sort((a, b) => a - b)
          .map((v) => (
            <option key={v} value={v}>
              {dollars(v)}
            </option>
          ))}
      </select>
      {wrong && <small role="alert">{wrong}</small>}
    </div>
  );
}
