"use client";

import { useState } from "react";
import { Combobox, type ComboboxOption } from "@/components/ui/Combobox";

const SAMPLE_OPTIONS: ComboboxOption[] = [
  { value: "flight-delay", label: "Flight Delay" },
  { value: "parametric-rain", label: "Parametric Rain" },
  { value: "defi-depeg", label: "DeFi Depeg" },
  { value: "smart-contract", label: "Smart Contract Failure" },
  { value: "oracle-outage", label: "Oracle Outage" },
];

interface ComboboxDemoProps {
  label?: string;
  "aria-label"?: string;
  placeholder?: string;
  filterable?: boolean;
  disabled?: boolean;
  withDisabledOption?: boolean;
}

/**
 * Stateful wrapper so the UI gallery Combobox specs hold their own value.
 * Must be a Client Component because it owns React state.
 */
export function ComboboxDemo({
  label,
  placeholder,
  filterable = true,
  disabled,
  withDisabledOption,
  ...rest
}: ComboboxDemoProps) {
  const [value, setValue] = useState<string | null>(null);
  const options = withDisabledOption
    ? SAMPLE_OPTIONS.map((o, i) => (i === 2 ? { ...o, disabled: true } : o))
    : SAMPLE_OPTIONS;

  if (label) {
    return (
      <Combobox
        label={label}
        options={options}
        value={value}
        onChange={setValue}
        placeholder={placeholder}
        filterable={filterable}
        disabled={disabled}
      />
    );
  }

  return (
    <Combobox
      aria-label={(rest as { "aria-label": string })["aria-label"] ?? "Coverage type"}
      options={options}
      value={value}
      onChange={setValue}
      placeholder={placeholder}
      filterable={filterable}
      disabled={disabled}
    />
  );
}
