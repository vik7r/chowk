/**
 * Geography. Distance drives discovery, delivery radius, and fee logic, so it
 * is computed from real coordinates on the server — never estimated in the UI.
 */

export const EARTH_RADIUS_KM = 6371.0088;

export type Coords = { lat: number; lng: number };

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in kilometres. */
export function haversineKm(a: Coords, b: Coords): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * A latitude/longitude box that fully contains the circle of `radiusKm` around
 * `centre`. Used as an index-friendly prefilter in SQL before the exact
 * haversine pass — turns a full table scan into an index range scan.
 */
export function boundingBox(centre: Coords, radiusKm: number) {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.cos(toRad(centre.lat));
  const lngDelta = radiusKm / (111.32 * Math.max(Math.abs(cosLat), 1e-6));

  return {
    minLat: clampLat(centre.lat - latDelta),
    maxLat: clampLat(centre.lat + latDelta),
    minLng: centre.lng - lngDelta,
    maxLng: centre.lng + lngDelta,
  };
}

function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat));
}

export function isValidCoords(c: Partial<Coords>): c is Coords {
  return (
    typeof c.lat === "number" &&
    typeof c.lng === "number" &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lng >= -180 &&
    c.lng <= 180
  );
}

export function servesLocation(store: Coords & { deliveryRadiusKm: number }, customer: Coords) {
  return haversineKm(store, customer) <= store.deliveryRadiusKm;
}

/**
 * Delivery estimate: shop prep time plus travel, assuming a two-wheeler
 * averaging 18 km/h through city traffic, with a 5-minute handover buffer.
 */
export function estimateDeliveryMins(distanceKm: number, prepTimeMins: number): number {
  const travelMins = (distanceKm / 18) * 60;
  return Math.max(prepTimeMins, Math.ceil(prepTimeMins + travelMins + 5));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

/** Store opening hours -> open right now? `minutes` is minutes past midnight. */
export function isOpenNow(
  hours: { dayOfWeek: number; opensAt: number; closesAt: number; isClosed: boolean }[],
  now: Date,
): boolean {
  const today = hours.find((h) => h.dayOfWeek === now.getDay());
  if (!today || today.isClosed) return false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  // Handles shops that close after midnight (closesAt < opensAt).
  if (today.closesAt < today.opensAt) {
    return minutes >= today.opensAt || minutes < today.closesAt;
  }
  return minutes >= today.opensAt && minutes < today.closesAt;
}
