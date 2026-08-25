"use client";

import { useCallback, useRef } from "react";

/**
 * Gives a control a ripple that starts where it was actually clicked.
 *
 * Returns props to spread onto the element. Position is written straight to
 * the node's style rather than held in state, so a click never re-renders the
 * tree — and the class does nothing at all until the handler fires, which is
 * what keeps it harmless without JavaScript.
 */
export function useRipple<T extends HTMLElement>() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onPointerDown = useCallback((event: React.PointerEvent<T>) => {
    const node = event.currentTarget;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = node.getBoundingClientRect();
    node.style.setProperty("--rx", `${event.clientX - rect.left}px`);
    node.style.setProperty("--ry", `${event.clientY - rect.top}px`);

    // Restart the animation on a rapid second click.
    node.removeAttribute("data-ripple");
    void node.offsetWidth;
    node.setAttribute("data-ripple", "on");

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => node.removeAttribute("data-ripple"), 640);
  }, []);

  return { className: "ripple", onPointerDown };
}
