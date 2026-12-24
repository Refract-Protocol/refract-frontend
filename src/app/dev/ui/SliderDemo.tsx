"use client";

import { useState } from "react";
import { Slider, type SliderProps } from "@/components/ui/Slider";

type SliderDemoProps = Omit<SliderProps, "value" | "onChange">;

/**
 * Stateful wrapper so the UI gallery Slider specs hold their own value.
 * Must be a Client Component because it owns React state.
 */
export function SliderDemo(props: SliderDemoProps) {
  const min = props.min ?? 0;
  const max = props.max ?? 100;
  const [val, setVal] = useState(Math.round((min + max) / 2));
  // Cast is safe: SliderDemoProps already satisfies the LabelRequirement union,
  // and we supply the required `value` / `onChange` here.
  return <Slider {...(props as SliderProps)} value={val} onChange={setVal} />;
}
