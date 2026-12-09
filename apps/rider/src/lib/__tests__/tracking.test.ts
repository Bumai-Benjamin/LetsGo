import { trackBooking } from "../backend";
import type { Booking } from "../booking-types";
import { addMinutes } from "../dates";
import { sampleDeparture, samplePositions } from "../sample-trips";
import {
  bearing,
  distanceKm,
  drivenPart,
  fitToBox,
  isStale,
  positionOnTimetable,
  progressAlong,
} from "../tracking";

const windhoek = samplePositions.Windhoek!;
const okahandja = samplePositions.Okahandja!;
const karibib = samplePositions.Karibib!;
const swakop = samplePositions.Swakopmund!;

describe("route maths", () => {
  it("measures Windhoek to Okahandja as about 66 km in a straight line", () => {
    expect(distanceKm(windhoek, okahandja)).toBeGreaterThan(60);
    expect(distanceKm(windhoek, okahandja)).toBeLessThan(72);
  });

  it("heads roughly north from Windhoek to Okahandja and west to Swakopmund", () => {
    const north = bearing(windhoek, okahandja);
    expect(north > 330 || north < 20).toBe(true);
    expect(bearing(karibib, swakop)).toBeGreaterThan(230);
    expect(bearing(karibib, swakop)).toBeLessThan(260);
  });

  it("finds the leg a position is on and how far along it", () => {
    const route = [windhoek, okahandja, karibib, swakop];
    const halfway = {
      lat: (okahandja.lat + karibib.lat) / 2,
      lng: (okahandja.lng + karibib.lng) / 2,
    };
    const { leg, t } = progressAlong(route, halfway);
    expect(leg).toBe(1);
    expect(t).toBeCloseTo(0.5, 1);
    const driven = drivenPart(route, halfway);
    expect(driven).toHaveLength(3);
    expect(driven[2]!.lng).toBeCloseTo(halfway.lng, 3);
  });

  it("fits the route inside the box with the padding kept", () => {
    const route = [windhoek, okahandja, karibib, swakop];
    const project = fitToBox(route, 390, 400, 40);
    for (const point of route) {
      const { x, y } = project(point);
      expect(x).toBeGreaterThanOrEqual(39.9);
      expect(x).toBeLessThanOrEqual(350.1);
      expect(y).toBeGreaterThanOrEqual(39.9);
      expect(y).toBeLessThanOrEqual(360.1);
    }
    // West is left and north is up.
    expect(project(swakop).x).toBeLessThan(project(windhoek).x);
    expect(project(okahandja).y).toBeLessThan(project(windhoek).y);
  });
});

describe("the vehicle on the timetable", () => {
  const stops = [
    {
      name: "Windhoek",
      position: windhoek,
      at: "2026-12-10T05:00:00.000Z",
      waitMinutes: 0,
    },
    {
      name: "Okahandja",
      position: okahandja,
      at: "2026-12-10T06:00:00.000Z",
      waitMinutes: 10,
    },
    {
      name: "Swakopmund",
      position: swakop,
      at: "2026-12-10T09:00:00.000Z",
      waitMinutes: 0,
    },
  ];

  it("waits at the start, moves between towns, and waits at stops", () => {
    expect(
      positionOnTimetable(stops, new Date("2026-12-10T04:59:00Z")).position,
    ).toEqual(windhoek);
    const half = positionOnTimetable(stops, new Date("2026-12-10T05:30:00Z"));
    expect(half.position.lat).toBeCloseTo(
      (windhoek.lat + okahandja.lat) / 2,
      4,
    );
    expect(half.speedKmh).toBeGreaterThan(50);
    const stopped = positionOnTimetable(
      stops,
      new Date("2026-12-10T06:05:00Z"),
    );
    expect(stopped.position).toEqual(okahandja);
    expect(stopped.speedKmh).toBe(0);
    expect(
      positionOnTimetable(stops, new Date("2026-12-10T10:00:00Z")).position,
    ).toEqual(swakop);
  });
});

describe("preview tracking for a booking", () => {
  const departure = sampleDeparture(
    `windhoek~swakopmund~${"2026-12-10"}~0700`,
  )!;
  const booking = {
    id: "b1",
    status: "booked",
    departure,
    pickup: { type: "point" },
  } as unknown as Booking;
  const at = (minutes: number) =>
    new Date(addMinutes(departure.departsAt, minutes));

  it("hasn't started before departure for a pickup-point rider", () => {
    const t = trackBooking(booking, at(-10));
    expect(t.state).toBe("not_started");
    expect(t.vehicle).toBeNull();
    expect(t.startsAt).toBe(departure.departsAt);
  });

  it("starts 45 minutes early for door to door, while riders are collected", () => {
    const door = {
      ...booking,
      pickup: { type: "door", address: "12 Nelson Mandela Ave" },
    } as Booking;
    const t = trackBooking(door, at(-30));
    expect(t.state).toBe("collecting");
    expect(t.startsAt).toBe(addMinutes(departure.departsAt, -45));
    expect(t.vehicle?.position).toEqual(windhoek);
  });

  it("passes stops on the way and counts the delay", () => {
    const late = {
      ...booking,
      departure: { ...departure, delayMinutes: 25 },
    } as Booking;
    const t = trackBooking(late, at(25 + 100));
    expect(t.state).toBe("on_the_way");
    expect(t.arrivesAt).toBe(addMinutes(departure.arrivesAt, 25));
    expect(t.stops.map((s) => [s.name, s.passed])).toEqual([
      ["Windhoek", true],
      ["Okahandja", true],
      ["Karibib", false],
      ["Swakopmund", false],
    ]);
  });

  it("arrives, and freezes where it was when the signal went", () => {
    expect(trackBooking(booking, at(400)).state).toBe("arrived");
    const lost = at(60).getTime();
    const t = trackBooking(booking, at(90), lost);
    expect(t.vehicle?.at).toBe(new Date(lost).toISOString());
    expect(isStale(t, at(90).getTime())).toBe(true);
  });

  it("has nothing to follow for a cancelled booking", () => {
    expect(() =>
      trackBooking({ ...booking, status: "cancelled" } as Booking, at(0)),
    ).toThrow("This booking has no trip to follow.");
  });
});
