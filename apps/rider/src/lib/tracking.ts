import type { GeoPoint, Tracking, TrackingStop } from "./booking-types";

/** Door-to-door pickups start this long before departure. */
export const PICKUP_LEAD_MINUTES = 45;

const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line distance between two points, in km. */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

/** Compass bearing from a to b, in degrees clockwise from north. */
export function bearing(a: GeoPoint, b: GeoPoint): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const lerp = (a: GeoPoint, b: GeoPoint, t: number): GeoPoint => ({
  lat: a.lat + (b.lat - a.lat) * t,
  lng: a.lng + (b.lng - a.lng) * t,
});

/**
 * How far along the route a position is: the leg it's on (0 is origin to the first stop)
 * and the share of that leg already driven, found by the closest point on the line.
 */
export function progressAlong(
  route: GeoPoint[],
  position: GeoPoint,
): { leg: number; t: number } {
  let best = { leg: 0, t: 0, d: Number.POSITIVE_INFINITY };
  for (let leg = 0; leg < route.length - 1; leg++) {
    const a = route[leg]!;
    const b = route[leg + 1]!;
    // Flat projection is fine at this scale.
    const k = Math.cos(rad(a.lat));
    const ax = a.lng * k;
    const bx = b.lng * k;
    const px = position.lng * k;
    const dx = bx - ax;
    const dy = b.lat - a.lat;
    const len = dx * dx + dy * dy;
    const t =
      len === 0
        ? 0
        : Math.min(
            1,
            Math.max(0, ((px - ax) * dx + (position.lat - a.lat) * dy) / len),
          );
    const d = distanceKm(position, lerp(a, b, t));
    if (d < best.d) best = { leg, t, d };
  }
  return { leg: best.leg, t: best.t };
}

/** The driven part of the route, ending at the vehicle. */
export function drivenPart(route: GeoPoint[], position: GeoPoint): GeoPoint[] {
  const { leg, t } = progressAlong(route, position);
  return [
    ...route.slice(0, leg + 1),
    lerp(route[leg]!, route[leg + 1] ?? route[leg]!, t),
  ];
}

/**
 * Turns points into screen coordinates that fit a box, keeping distances true east to west
 * and north to south. Used to draw the route without a tile map.
 */
export function fitToBox(
  points: GeoPoint[],
  width: number,
  height: number,
  padding: number,
): (p: GeoPoint) => { x: number; y: number } {
  const k = Math.cos(
    rad(points.reduce((sum, p) => sum + p.lat, 0) / Math.max(1, points.length)),
  );
  const xs = points.map((p) => p.lng * k);
  const ys = points.map((p) => -p.lat);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min(
    (width - padding * 2) / spanX,
    (height - padding * 2) / spanY,
  );
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return (p) => ({
    x: offX + (p.lng * k - minX) * scale,
    y: offY + (-p.lat - minY) * scale,
  });
}

/** The next stop still to come, or null once at the destination. */
export function nextStop(tracking: Tracking): TrackingStop | null {
  return tracking.stops.find((stop, i) => i > 0 && !stop.passed) ?? null;
}

/** The vehicle hasn't been heard from for over a minute: no signal on the road. */
export function isStale(tracking: Tracking, now = Date.now()): boolean {
  if (!tracking.vehicle) return false;
  return now - new Date(tracking.vehicle.at).getTime() > 60_000;
}

export interface TimedStop {
  name: string;
  position: GeoPoint;
  /** Arrival time at the stop. */
  at: string;
  waitMinutes: number;
}

/**
 * Where a vehicle keeping to the timetable would be: waiting at a stop, or moving along a
 * leg in proportion to the time. Used by preview mode to pretend to be the driver's phone.
 */
export function positionOnTimetable(
  stops: TimedStop[],
  now: Date,
): { position: GeoPoint; heading: number; speedKmh: number } {
  const time = now.getTime();
  const first = stops[0]!;
  const heading0 = bearing(first.position, (stops[1] ?? first).position);
  if (time <= new Date(first.at).getTime() + first.waitMinutes * 60_000) {
    return { position: first.position, heading: heading0, speedKmh: 0 };
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    const leave = new Date(a.at).getTime() + a.waitMinutes * 60_000;
    const arrive = new Date(b.at).getTime();
    const heading = bearing(a.position, b.position);
    if (time < arrive) {
      const t = Math.min(
        1,
        Math.max(0, (time - leave) / Math.max(1, arrive - leave)),
      );
      const hours = Math.max(1, arrive - leave) / 3_600_000;
      return {
        position: lerp(a.position, b.position, t),
        heading,
        speedKmh: Math.round(
          (distanceKm(a.position, b.position) * 1.15) / hours,
        ),
      };
    }
    if (time < arrive + b.waitMinutes * 60_000) {
      return { position: b.position, heading, speedKmh: 0 };
    }
  }
  const last = stops[stops.length - 1]!;
  const before = stops[stops.length - 2] ?? last;
  return {
    position: last.position,
    heading: bearing(before.position, last.position),
    speedKmh: 0,
  };
}
