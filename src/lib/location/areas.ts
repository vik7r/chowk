import type { Coords } from "@/lib/geo/distance";

/**
 * The client-safe half of the location module.
 *
 * `current.ts` reads the cookie and therefore imports `next/headers`, which
 * cannot be pulled into a client bundle. The picker needs these constants and
 * nothing else, so they live apart from the reader rather than dragging the
 * server runtime across the boundary with them.
 */

export const LOCATION_COOKIE = "chowk_loc";

export type SavedLocation = Coords & { label: string };

export const DEFAULT_LOCATION: SavedLocation = {
  lat: 19.0176,
  lng: 72.8562,
  label: "Dadar, Mumbai",
};

/** Neighbourhoods we can offer by name. Real coordinates, so distances hold. */
export const KNOWN_AREAS: SavedLocation[] = [
  { label: "Dadar, Mumbai", lat: 19.0176, lng: 72.8562 },
  { label: "Matunga, Mumbai", lat: 19.0270, lng: 72.8570 },
  { label: "Sion, Mumbai", lat: 19.0392, lng: 72.8619 },
  { label: "Wadala, Mumbai", lat: 19.0176, lng: 72.8672 },
  { label: "Bandra, Mumbai", lat: 19.0596, lng: 72.8295 },
  { label: "Lower Parel, Mumbai", lat: 18.9967, lng: 72.8300 },
];
