"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Animates a number from its previous value (0 on mount) to `value`.
 * Part of the HUD design language: numbers "roll" when they change.
 * Respects prefers-reduced-motion (jumps straight to the value).
 */
export function CountUp({ value, format = (n) => String(Math.round(n)), duration = 600 }: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = ms ? Math.min(1, (t - start) / ms) : 1;
      const v = a + (value - a) * (1 - Math.pow(1 - k, 3)); // ease-out cubic
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{format(shown)}</>;
}
