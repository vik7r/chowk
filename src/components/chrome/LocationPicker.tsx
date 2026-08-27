"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Crosshair, MapPin } from "lucide-react";
import { KNOWN_AREAS, LOCATION_COOKIE, type SavedLocation } from "@/lib/location/areas";

/**
 * The lane you're shopping from. Everything on the home page — which shops,
 * how far, how long — is computed from this pin, so it sits in the header
 * rather than buried in settings.
 */
export function LocationPicker({ current }: { current: SavedLocation }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = (next: SavedLocation) => {
    // A year is fine: it is a convenience, not a credential.
    document.cookie = `${LOCATION_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
    setOpen(false);
    startTransition(() => router.refresh());
  };

  const useDeviceLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        save({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: "Your location",
        });
      },
      // Denied or unavailable: keep the pin we already have and say nothing.
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="relative">
      <button
        type="button"
        className="btn btn-ghost btn-sm max-w-[7rem] gap-1.5 sm:max-w-[13rem]"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <MapPin size={14} className="shrink-0" style={{ color: "var(--signal)" }} />
        <span className="truncate text-[0.8125rem] font-medium">{current.label}</span>
        <ChevronDown
          size={13}
          className="shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : undefined, color: "var(--ink-faint)" }}
        />
      </button>

      {open && (
        <>
          {/* Click-away catcher, behind the panel but above the page. */}
          <button
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close location picker"
            onClick={() => setOpen(false)}
          />

          <div
            className="popover rise fixed inset-x-3 top-[calc(var(--header-h)+0.5rem)] z-50 max-h-[calc(100dvh-var(--header-h)-1.5rem)] overflow-y-auto p-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:max-h-none sm:overflow-visible sm:w-72"
            role="listbox"
          >
            <button
              type="button"
              className="side-link w-full justify-start"
              onClick={useDeviceLocation}
              disabled={locating}
            >
              <Crosshair size={15} style={{ color: "var(--signal)" }} />
              {locating ? "Finding you…" : "Use my current location"}
            </button>

            <div className="rule-fade my-2" />

            <p className="eyebrow px-3 pb-1.5">Neighbourhoods</p>

            {KNOWN_AREAS.map((area) => {
              const active = Math.abs(area.lat - current.lat) < 0.0005 &&
                             Math.abs(area.lng - current.lng) < 0.0005;
              return (
                <button
                  key={area.label}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className="side-link w-full justify-between"
                  data-active={active ? "true" : undefined}
                  onClick={() => save(area)}
                  disabled={pending}
                >
                  <span className="flex items-center gap-2.5">
                    <MapPin size={14} />
                    {area.label}
                  </span>
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
