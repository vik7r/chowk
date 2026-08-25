import { describe, it, expect } from "vitest";
import {
  haversineKm, boundingBox, isValidCoords, servesLocation,
  estimateDeliveryMins, formatDistance, isOpenNow,
} from "../../src/lib/geo/distance";

const DADAR = { lat: 19.0176, lng: 72.8562 };
const BANDRA = { lat: 19.0596, lng: 72.8295 };
const DELHI = { lat: 28.6139, lng: 77.209 };

describe("haversineKm", () => {
  it("returns zero for the same point", () => {
    expect(haversineKm(DADAR, DADAR)).toBe(0);
  });
  it("matches known Mumbai distances within a tolerance", () => {
    const d = haversineKm(DADAR, BANDRA);
    expect(d).toBeGreaterThan(4.5);
    expect(d).toBeLessThan(6.5);
  });
  it("matches the Mumbai–Delhi great-circle distance", () => {
    expect(haversineKm(DADAR, DELHI)).toBeGreaterThan(1130);
    expect(haversineKm(DADAR, DELHI)).toBeLessThan(1180);
  });
  it("is symmetric", () => {
    expect(haversineKm(DADAR, BANDRA)).toBeCloseTo(haversineKm(BANDRA, DADAR), 9);
  });
});

describe("boundingBox", () => {
  it("fully contains every point inside the radius", () => {
    const radius = 5;
    const box = boundingBox(DADAR, radius);
    // Sample the circle; every point within the radius must fall in the box.
    for (let bearing = 0; bearing < 360; bearing += 5) {
      const rad = (bearing * Math.PI) / 180;
      const dLat = (radius / 111.32) * Math.cos(rad);
      const dLng = (radius / (111.32 * Math.cos((DADAR.lat * Math.PI) / 180))) * Math.sin(rad);
      const p = { lat: DADAR.lat + dLat, lng: DADAR.lng + dLng };
      if (haversineKm(DADAR, p) <= radius) {
        expect(p.lat).toBeGreaterThanOrEqual(box.minLat);
        expect(p.lat).toBeLessThanOrEqual(box.maxLat);
        expect(p.lng).toBeGreaterThanOrEqual(box.minLng);
        expect(p.lng).toBeLessThanOrEqual(box.maxLng);
      }
    }
  });
  it("clamps latitude near the poles", () => {
    const box = boundingBox({ lat: 89.9, lng: 0 }, 100);
    expect(box.maxLat).toBeLessThanOrEqual(90);
  });
});

describe("isValidCoords", () => {
  it("accepts real coordinates and rejects junk", () => {
    expect(isValidCoords(DADAR)).toBe(true);
    expect(isValidCoords({ lat: 91, lng: 0 })).toBe(false);
    expect(isValidCoords({ lat: 0, lng: 181 })).toBe(false);
    expect(isValidCoords({ lat: NaN, lng: 0 })).toBe(false);
    expect(isValidCoords({ lat: 19 })).toBe(false);
  });
});

describe("delivery radius", () => {
  it("serves a customer inside the radius and refuses one outside", () => {
    expect(servesLocation({ ...DADAR, deliveryRadiusKm: 10 }, BANDRA)).toBe(true);
    expect(servesLocation({ ...DADAR, deliveryRadiusKm: 2 }, BANDRA)).toBe(false);
  });
});

describe("estimateDeliveryMins", () => {
  it("never promises less than the shop's prep time", () => {
    expect(estimateDeliveryMins(0, 20)).toBeGreaterThanOrEqual(20);
  });
  it("grows with distance", () => {
    expect(estimateDeliveryMins(5, 20)).toBeGreaterThan(estimateDeliveryMins(1, 20));
  });
});

describe("formatDistance", () => {
  it("switches to metres below a kilometre", () => {
    expect(formatDistance(0.4)).toBe("400 m");
    expect(formatDistance(2.35)).toBe("2.4 km");
  });
});

describe("isOpenNow", () => {
  const hours = [{ dayOfWeek: 5, opensAt: 9 * 60, closesAt: 21 * 60, isClosed: false }];
  it("is open during hours and shut outside them", () => {
    expect(isOpenNow(hours, new Date("2026-08-14T12:00:00"))).toBe(true);  // Friday noon
    expect(isOpenNow(hours, new Date("2026-08-14T22:00:00"))).toBe(false); // Friday 10pm
  });
  it("is shut on a day with no hours recorded", () => {
    expect(isOpenNow(hours, new Date("2026-08-16T12:00:00"))).toBe(false); // Sunday
  });
  it("handles a shop that closes after midnight", () => {
    const late = [{ dayOfWeek: 5, opensAt: 18 * 60, closesAt: 2 * 60, isClosed: false }];
    expect(isOpenNow(late, new Date("2026-08-14T23:30:00"))).toBe(true);
    expect(isOpenNow(late, new Date("2026-08-14T15:00:00"))).toBe(false);
  });
  it("honours an explicit closed flag", () => {
    const shut = [{ dayOfWeek: 5, opensAt: 0, closesAt: 1439, isClosed: true }];
    expect(isOpenNow(shut, new Date("2026-08-14T12:00:00"))).toBe(false);
  });
});
