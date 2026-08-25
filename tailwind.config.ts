import type { Config } from "tailwindcss";

/**
 * Colours live in CSS custom properties (globals.css), not here — that keeps
 * one source of truth and lets the dark theme swap without a class rewrite.
 */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        "paper-raised": "var(--paper-raised)",
        "paper-sunken": "var(--paper-sunken)",
        "paper-deep": "var(--paper-deep)",
        ink: "var(--ink)",
        "ink-muted": "var(--ink-muted)",
        "ink-faint": "var(--ink-faint)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        signal: "var(--signal)",
        fresh: "var(--fresh)",
        alert: "var(--alert)",
        amber: "var(--amber)",
        violet: "var(--violet)",
      },
      fontFamily: {
        display: ["var(--font-display)"],
        sans: ["var(--font-body)"],
        mono: ["var(--font-mono)"],
      },
      borderRadius: {
        DEFAULT: "var(--radius)",
        sm: "var(--radius-sm)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },
      boxShadow: {
        e1: "var(--elev-1)",
        e2: "var(--elev-2)",
        e3: "var(--elev-3)",
        e4: "var(--elev-4)",
        glow: "var(--glow-signal)",
      },
      transitionTimingFunction: {
        spatial: "var(--ease)",
        out: "var(--ease-out)",
      },
      maxWidth: { shell: "82rem" },
    },
  },
  plugins: [],
} satisfies Config;
