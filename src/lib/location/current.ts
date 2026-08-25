import { cookies } from "next/headers";
import { isValidCoords, type Coords } from "@/lib/geo/distance";
import { DEFAULT_LOCATION, LOCATION_COOKIE, type SavedLocation } from "@/lib/location/areas";

/**
 * Where the customer is standing. Discovery is meaningless without it, so
 * there is always an answer — a saved pin, or the default.
 *
 * Stored in a plain cookie rather than the database because it changes with
 * the person, not with the account: the same login orders to the office at
 * noon and home at night, and a signed-out visitor still deserves a lane.
 *
 * Server-only — it reads `next/headers`. Client components import the
 * constants from `@/lib/location/areas` instead.
 */
export async function currentLocation(): Promise<SavedLocation> {
  const raw = (await cookies()).get(LOCATION_COOKIE)?.value;
  if (!raw) return { ...DEFAULT_LOCATION };

  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<SavedLocation>;
    // A cookie is user-editable input like any other — validate before trusting.
    const coords: Partial<Coords> = { lat: parsed.lat, lng: parsed.lng };
    if (!isValidCoords(coords)) return { ...DEFAULT_LOCATION };

    return {
      lat: coords.lat,
      lng: coords.lng,
      label: typeof parsed.label === "string" && parsed.label.length <= 80
        ? parsed.label
        : "Pinned location",
    };
  } catch {
    return { ...DEFAULT_LOCATION };
  }
}

export { DEFAULT_LOCATION, KNOWN_AREAS, LOCATION_COOKIE } from "@/lib/location/areas";
export type { SavedLocation } from "@/lib/location/areas";
