import { useEffect, useRef } from "react";

/**
 * Moves focus to the step's heading when the step changes (not on first render,
 * where the router already focused the main region). Screen-reader users hear
 * the new step; keyboard users continue from it (WCAG 2.4.3).
 */
export function useStepFocus<Step>(step: Step) {
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    heading.current?.focus();
  }, [step]);
  return heading;
}
