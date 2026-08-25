"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/**
 * Flips `data-theme` on the document root, which is the only thing the whole
 * palette hangs off. The choice persists in localStorage; with nothing saved
 * we follow the system, so the first paint matches what the OS already told
 * the browser to expect.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("chowk-theme") as Theme | null;
    const system: Theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    setTheme(stored ?? system);
  }, []);

  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("chowk-theme", theme);
  }, [theme]);

  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon btn-sm"
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
    >
      {/* Both icons are rendered and cross-faded, so the button never resizes
          or flashes empty between states. */}
      <span className="relative block h-4 w-4">
        <Sun
          size={16}
          className="absolute inset-0 transition-all duration-300"
          style={{
            opacity: theme === "dark" ? 0 : 1,
            transform: theme === "dark" ? "rotate(-90deg) scale(0.6)" : "none",
          }}
        />
        <Moon
          size={16}
          className="absolute inset-0 transition-all duration-300"
          style={{
            opacity: theme === "dark" ? 1 : 0,
            transform: theme === "dark" ? "none" : "rotate(90deg) scale(0.6)",
          }}
        />
      </span>
    </button>
  );
}

/**
 * Applies the saved theme before first paint. Rendered in <head> as a blocking
 * script — without it the page paints light, then snaps to dark once React
 * hydrates, which is the flash every theme switcher is judged on.
 */
export function ThemeScript() {
  const script = `(function(){try{var t=localStorage.getItem('chowk-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
