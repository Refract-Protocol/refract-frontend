"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

/**
 * A single-thumb range slider primitive.
 *
 * Wraps a native `<input type="range">` so it stays keyboard operable
 * (arrows, PageUp/PageDown, Home/End) while adding labelling, preset
 * "chip" stops, a formatted value readout and cross-browser thumb styling.
 *
 * Either `label` (renders a visible `<label>`) or `aria-label` (screen-reader
 * only) is required so the control always has an accessible name — matching
 * the same constraint enforced by `Input`.
 *
 * @example
 * <Slider
 *   label="Coverage duration"
 *   value={days}
 *   onChange={setDays}
 *   min={1}
 *   max={365}
 *   presets={[30, 60, 90, 365]}
 *   formatValue={(v) => `${v} day${v === 1 ? "" : "s"}`}
 *   hint="How long your cover lasts."
 * />
 */

/** Requires either a visible `label` or an `aria-label` for screen readers. */
type LabelRequirement =
  | { label: string; "aria-label"?: string }
  | { label?: never; "aria-label": string };

export type SliderProps = LabelRequirement & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Discrete stops rendered as keyboard-reachable chips. */
  presets?: number[];
  /** Formats the value for the readout and `aria-valuetext`. */
  formatValue?: (value: number) => string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
};

const defaultFormat = (value: number) => String(value);

/** Clamp a value into the inclusive `[min, max]` range. */
function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundToStep(value: number, min: number, step: number): number {
  if (step <= 0) return value;
  const steps = Math.round((value - min) / step);
  return min + steps * step;
}

/**
 * Slider primitive with ticks, presets and cross-browser thumb styling.
 */
export function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  presets,
  formatValue = defaultFormat,
  hint,
  error,
  disabled = false,
  id,
  className,
  ...rest
}: SliderProps & { "aria-label"?: string }) {
  const generatedId = useId();
  const inputId = id ?? `slider-${generatedId}`;
  const labelId = `${inputId}-label`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const safeValue = clamp(value, min, max);
  const pct = max === min ? 0 : ((safeValue - min) / (max - min)) * 100;
  const valueText = formatValue(safeValue);

  const describedBy =
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

  const prefersReducedMotion = usePrefersReducedMotion();
  const [active, setActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = useCallback(
    (next: number) => {
      const clamped = clamp(roundToStep(next, min, step), min, max);
      if (clamped !== value) onChange(clamped);
    },
    [min, max, step, value, onChange]
  );

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    commit(Number(event.target.value));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const pageStep = step * 10;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        event.preventDefault();
        commit(safeValue + step);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        event.preventDefault();
        commit(safeValue - step);
        break;
      case "PageUp":
        event.preventDefault();
        commit(safeValue + pageStep);
        break;
      case "PageDown":
        event.preventDefault();
        commit(safeValue - pageStep);
        break;
      case "Home":
        event.preventDefault();
        commit(min);
        break;
      case "End":
        event.preventDefault();
        commit(max);
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    if (!active) return;
    const stop = () => setActive(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [active]);

  const showTooltip = active && !disabled;

  // Determine the accessible name source for the input element:
  // - If a visible label is rendered, prefer aria-labelledby (points at the
  //   <label> element) so screen readers announce the same text the sighted
  //   user reads rather than duplicating it from aria-label.
  // - If only aria-label was supplied (no visible label), fall through to the
  //   aria-label spread from `rest`.
  const ariaLabelledBy = label ? labelId : undefined;

  return (
    <div className={["pm-slider-field", className].filter(Boolean).join(" ")}>
      <div className="pm-slider-field__header">
        {label ? (
          <label id={labelId} className="pm-slider-field__label" htmlFor={inputId}>
            {label}
          </label>
        ) : null}
        <output className="pm-slider-field__value" htmlFor={inputId} aria-live="polite">
          {valueText}
        </output>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        className="pm-slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={safeValue}
        disabled={disabled}
        aria-labelledby={ariaLabelledBy}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={safeValue}
        aria-valuetext={valueText}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        style={{ ["--pct" as string]: `${pct}%` }}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPointerDown={() => setActive(true)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        {...rest}
      />
      <span
        className="pm-slider-tooltip"
        data-visible={showTooltip ? "true" : "false"}
        data-reduced-motion={prefersReducedMotion ? "true" : "false"}
        style={{ left: `${pct}%` }}
        aria-hidden="true"
      >
        {valueText}
      </span>

      {presets && presets.length > 0 ? (
        <div className="pm-slider-field__presets" role="group" aria-label={label ? `${label} presets` : "Presets"}>
          {presets.map((preset) => {
            const presetValue = clamp(preset, min, max);
            const isActive = presetValue === safeValue;
            return (
              <button
                key={preset}
                type="button"
                className="pm-slider-field__preset"
                aria-pressed={isActive}
                disabled={disabled}
                onClick={() => onChange(presetValue)}
              >
                {formatValue(presetValue)}
              </button>
            );
          })}
        </div>
      ) : null}

      {error ? (
        <p id={errorId} className="pm-slider-field__error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="pm-slider-field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
