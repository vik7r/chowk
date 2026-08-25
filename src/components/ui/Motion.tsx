"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Reveals its children once they scroll into view.
 *
 * The hidden state is applied in an effect rather than in the markup, so a
 * visitor without JavaScript — or with reduced motion on — gets the content
 * immediately instead of a permanently blank page. That ordering is the whole
 * trick; an animation that can strand content is a bug, not a flourish.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const ref = useRef<HTMLElement>(null);
  const [armed, setArmed] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (prefersReducedMotion()) return;

    setArmed(true);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref as never}
      className={cn(armed && "reveal", className)}
      data-shown={shown ? "true" : undefined}
      style={delay ? ({ "--reveal-delay": `${delay}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}

/**
 * Tracks the cursor across a surface and hands the position to CSS as
 * `--mx`/`--my`, which `.spotlight` turns into a specular highlight. Pointer
 * position is written straight to the element's style — no state, so moving
 * the mouse never re-renders the tree underneath.
 */
export function Spotlight({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      className={cn("spotlight", className)}
      onPointerMove={(event) => {
        const node = ref.current;
        if (!node) return;
        const rect = node.getBoundingClientRect();
        node.style.setProperty("--mx", `${event.clientX - rect.left}px`);
        node.style.setProperty("--my", `${event.clientY - rect.top}px`);
      }}
    >
      {children}
    </div>
  );
}

const groupIN = (n: number) => n.toLocaleString("en-IN");

/**
 * Counts a figure up when it first appears. Eases out, lands on the exact
 * value, and is skipped entirely under reduced motion — the final number is
 * the point, the animation is not.
 */
export function CountUp({
  value,
  duration = 1100,
  format,
  className,
}: {
  value: number;
  duration?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const formatRef = useRef(format ?? groupIN);
  formatRef.current = format ?? groupIN;

  const [display, setDisplay] = useState(() => (format ?? groupIN)(value));

  useEffect(() => {
    const node = ref.current;
    if (!node || prefersReducedMotion()) return;

    let frame = 0;
    let start: number | null = null;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();

      const step = (now: number) => {
        start ??= now;
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(formatRef.current(Math.round(value * eased)));
        if (progress < 1) frame = requestAnimationFrame(step);
      };

      setDisplay(formatRef.current(0));
      frame = requestAnimationFrame(step);
    }, { threshold: 0.4 });

    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
    // The formatter is read through a ref rather than listed here on purpose:
    // callers pass an inline arrow, so a new identity arrives on every render.
    // As a dependency it would tear down the observer and cancel the frame on
    // each tick of its own animation, pinning every figure at zero forever.
  }, [value, duration]);

  return <span ref={ref} className={className}>{display}</span>;
}
