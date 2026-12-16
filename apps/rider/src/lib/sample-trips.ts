/**
 * Sample towns and departures for preview mode, matching the app designs: the 07:00
 * Windhoek → Swakopmund with Petrus N. in a Toyota Quantum, N$ 280 a seat, 6 of 14
 * seats left. Departures are made for whatever day the rider picks, so preview works
 * on any date.
 */
import type {
  BookingSettings,
  DepartureDetail,
  DepartureSummary,
  SeatCell,
  Stop,
  Town,
  VehicleKind,
} from "./booking-types";
import { addDays, addMinutes, fromDayKey } from "./dates";

export const sampleSettings: BookingSettings = {
  depositRate: 0.25,
  holdMinutes: 10,
  doorToDoorCents: 5000,
  bagsIncludedPerSeat: 1,
  extraBagCents: 3000,
  parcelCents: 3000,
};

const town = (
  name: string,
  region: string,
  tripsThisWeek?: number,
  fromPriceCents?: number,
): Town => ({
  id: name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, "-"),
  name,
  region,
  ...(tripsThisWeek ? { tripsThisWeek } : {}),
  ...(fromPriceCents ? { fromPriceCents } : {}),
});

export const sampleTowns: Town[] = [
  town("Windhoek", "Khomas"),
  town("Swakopmund", "Erongo", 18, 28000),
  town("Walvis Bay", "Erongo", 9, 30000),
  town("Oshakati", "Oshana", 14, 30000),
  town("Keetmanshoop", "ǁKaras", 6, 33000),
  town("Rundu", "Kavango East", 7, 38000),
  town("Okahandja", "Otjozondjupa"),
  town("Otjiwarongo", "Otjozondjupa"),
  town("Tsumeb", "Oshikoto"),
  town("Ondangwa", "Oshana"),
  town("Katima Mulilo", "Zambezi"),
  town("Gobabis", "Omaheke"),
  town("Rehoboth", "Hardap"),
  town("Mariental", "Hardap"),
  town("Lüderitz", "ǁKaras"),
];

const townById = (id: string) => sampleTowns.find((t) => t.id === id);

export const seatMaps: Record<string, SeatCell[][]> = {
  quantum_14: [
    [1, 2, "A", "D"],
    [3, 4, "A", 5],
    [6, 7, "A", 8],
    [9, 10, "A", 11],
    [12, 13, "A", 14],
  ],
  sedan_4: [
    [1, null, "D"],
    [2, 3, 4],
  ],
};

interface Vehicle {
  make: string;
  model: string;
  kind: VehicleKind;
  plate: string;
  seatLayout: keyof typeof seatMaps;
  features: string[];
}

const quantum = (plate: string): Vehicle => ({
  make: "Toyota",
  model: "Quantum",
  kind: "minibus",
  plate,
  seatLayout: "quantum_14",
  features: ["14 seats", "Aircon"],
});
const sedan = (
  make: string,
  model: string,
  plate: string,
  kind: VehicleKind = "sedan",
): Vehicle => ({
  make,
  model,
  kind,
  plate,
  seatLayout: "sedan_4",
  features: ["4 seats", "Aircon"],
});

interface Template {
  time: string;
  minutes?: number;
  priceCents: number;
  vehicle: Vehicle;
  driver: DepartureSummary["driver"];
  pickupPoint?: string;
  doorToDoor?: boolean;
  taken: number[];
}

interface RouteDef {
  minutes: number;
  /** Stops after leaving, as minutes into the trip and minutes waiting. */
  stops: [string, number, number][];
  /** Weekdays with no departures (0 Sunday). */
  noTripsOn?: number[];
  templates: Template[];
}

const driver = (name: string, rating: number, trips: number) => ({
  name,
  initials: name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase(),
  rating,
  trips,
});

const all = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const routes: Record<string, RouteDef> = {
  "windhoek>swakopmund": {
    minutes: 270,
    stops: [
      ["Okahandja", 60, 5],
      ["Karibib", 150, 15],
    ],
    noTripsOn: [0],
    templates: [
      {
        time: "06:00",
        priceCents: 28000,
        vehicle: quantum("N 2290 W"),
        driver: driver("Selma H.", 4.7, 208),
        taken: all(14),
      },
      {
        time: "07:00",
        priceCents: 28000,
        vehicle: quantum("N 4567 W"),
        driver: driver("Petrus N.", 4.8, 312),
        taken: [1, 2, 3, 4, 8, 9, 10, 12],
      },
      {
        time: "08:30",
        minutes: 240,
        priceCents: 35000,
        vehicle: sedan("Toyota", "Corolla", "N 12345 W"),
        driver: driver("Johannes K.", 4.9, 145),
        pickupPoint: "Maerua Mall",
        taken: [2, 3, 4],
      },
      {
        time: "10:00",
        minutes: 255,
        priceCents: 32000,
        vehicle: sedan("VW", "Polo", "N 7781 W", "hatchback"),
        driver: driver("Anna M.", 4.6, 61),
        pickupPoint: "Katutura",
        doorToDoor: false,
        taken: [],
      },
    ],
  },
  "windhoek>walvis-bay": {
    minutes: 300,
    stops: [
      ["Okahandja", 60, 5],
      ["Karibib", 150, 15],
      ["Swakopmund", 265, 5],
    ],
    templates: [
      {
        time: "08:00",
        priceCents: 30000,
        vehicle: quantum("N 3318 W"),
        driver: driver("Ruusa S.", 4.5, 97),
        taken: [1, 2, 5, 6, 9, 10],
      },
      {
        time: "14:00",
        priceCents: 30000,
        vehicle: quantum("N 3320 W"),
        driver: driver("Ruusa S.", 4.5, 97),
        taken: [3, 4],
      },
    ],
  },
  "windhoek>oshakati": {
    minutes: 450,
    stops: [
      ["Okahandja", 60, 5],
      ["Otjiwarongo", 180, 15],
      ["Tsumeb", 300, 10],
      ["Ondangwa", 420, 5],
    ],
    templates: [
      {
        time: "05:30",
        priceCents: 30000,
        vehicle: quantum("N 2295 W"),
        driver: driver("Ester I.", 4.7, 254),
        taken: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      },
      {
        time: "14:00",
        priceCents: 32000,
        vehicle: quantum("N 7740 W"),
        driver: driver("Josef K.", 4.6, 188),
        taken: [1, 3, 6, 9],
      },
    ],
  },
  "windhoek>rundu": {
    minutes: 450,
    stops: [
      ["Okahandja", 60, 5],
      ["Otjiwarongo", 180, 15],
      ["Grootfontein", 300, 10],
    ],
    templates: [
      {
        time: "06:00",
        priceCents: 38000,
        vehicle: quantum("N 7731 W"),
        driver: driver("Josef K.", 4.6, 188),
        taken: [1, 2, 3, 4, 6, 7, 8],
      },
    ],
  },
  "windhoek>keetmanshoop": {
    minutes: 330,
    stops: [
      ["Rehoboth", 60, 5],
      ["Mariental", 180, 15],
    ],
    templates: [
      {
        time: "07:30",
        priceCents: 33000,
        vehicle: sedan("Toyota", "Corolla", "N 1550 W"),
        driver: driver("Maria G.", 4.9, 120),
        taken: [1, 2],
      },
      {
        time: "13:30",
        priceCents: 33000,
        vehicle: quantum("N 1561 W"),
        driver: driver("Maria G.", 4.9, 120),
        taken: [2, 3, 7],
      },
    ],
  },
};

/** The route between two towns, either direction (stops reversed on the way back). */
function routeFor(fromId: string, toId: string): RouteDef | null {
  const out = routes[`${fromId}>${toId}`];
  if (out) return out;
  const back = routes[`${toId}>${fromId}`];
  if (!back) return null;
  return {
    ...back,
    stops: back.stops
      .map(([name, at, wait]): [string, number, number] => [
        name,
        back.minutes - at,
        wait,
      ])
      .reverse(),
    noTripsOn: back.noTripsOn?.map((d) => (d + 1) % 7),
    templates: back.templates.map((t) => ({
      ...t,
      time: `${String((Number(t.time.slice(0, 2)) + 7) % 24).padStart(2, "0")}${t.time.slice(2)}`,
      taken: t.taken.filter((seat) => seat % 3 !== 0),
    })),
  };
}

function build(
  fromId: string,
  toId: string,
  date: string,
  t: Template,
  route: RouteDef,
): DepartureDetail {
  const from = townById(fromId)!;
  const to = townById(toId)!;
  const [h = 0, m = 0] = t.time.split(":").map(Number);
  const leave = fromDayKey(date);
  leave.setHours(h, m, 0, 0);
  const departsAt = leave.toISOString();
  const minutes = t.minutes ?? route.minutes;
  const seatMap = seatMaps[t.vehicle.seatLayout] ?? [];
  const seatCount = seatMap
    .flat()
    .filter((cell) => typeof cell === "number").length;
  const stops: Stop[] = route.stops.map(([name, at, wait]) => ({
    name,
    at: addMinutes(departsAt, Math.round((at * minutes) / route.minutes)),
    waitMinutes: wait,
  }));
  return {
    id: `${fromId}~${toId}~${date}~${t.time.replace(":", "")}`,
    from,
    to,
    departsAt,
    arrivesAt: addMinutes(departsAt, minutes),
    seatPriceCents: t.priceCents,
    seatCount,
    seatsLeft: seatCount - t.taken.length,
    vehicle: {
      make: t.vehicle.make,
      model: t.vehicle.model,
      kind: t.vehicle.kind,
      plate: t.vehicle.plate,
      seatLayout: t.vehicle.seatLayout,
    },
    driver: t.driver,
    pickupPoint:
      fromId === "windhoek" ? (t.pickupPoint ?? "Wernhil Park") : "Town centre",
    dropoffPoint: toId === "windhoek" ? "Wernhil Park" : "Town centre",
    doorToDoor: t.doorToDoor ?? true,
    delayMinutes: 0,
    stops,
    seatMap,
    takenSeats: [...t.taken],
    features: t.vehicle.features,
  };
}

/** Every sample departure between two towns on a day, earliest first. */
export function sampleDepartures(
  fromId: string,
  toId: string,
  date: string,
): DepartureDetail[] {
  const route = routeFor(fromId, toId);
  if (!route || route.noTripsOn?.includes(fromDayKey(date).getDay())) return [];
  return route.templates
    .map((t) => build(fromId, toId, date, t, route))
    .sort((a, b) => a.departsAt.localeCompare(b.departsAt));
}

/** One sample departure by id. */
export function sampleDeparture(id: string): DepartureDetail | null {
  const [fromId, toId, date, hhmm] = id.split("~");
  if (!fromId || !toId || !date || !hhmm) return null;
  return sampleDepartures(fromId, toId, date).find((d) => d.id === id) ?? null;
}

/** How many departures each nearby day has, for the "no trips that day" screen. */
export function nearbyCounts(
  fromId: string,
  toId: string,
  date: string,
): { date: string; count: number }[] {
  return [-1, 1, -2, 2, 3]
    .map((offset) => addDays(date, offset))
    .map((day) => ({
      date: day,
      count: sampleDepartures(fromId, toId, day).length,
    }));
}

/**
 * A made-up mobile number for a sample driver, the same every time for the same name.
 * Preview only: real numbers come from the API with the rider's own booking.
 */
export function sampleDriverPhone(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 10_000_000;
  return `+26481${String(hash).padStart(7, "0")}`;
}

/** Where the sample towns and stops are, for the tracking map in preview mode. */
export const samplePositions: Record<string, { lat: number; lng: number }> = {
  Windhoek: { lat: -22.5609, lng: 17.0658 },
  Okahandja: { lat: -21.9833, lng: 16.9167 },
  Karibib: { lat: -21.9333, lng: 15.85 },
  Swakopmund: { lat: -22.6784, lng: 14.5266 },
  "Walvis Bay": { lat: -22.9576, lng: 14.5053 },
  Otjiwarongo: { lat: -20.4637, lng: 16.6477 },
  Tsumeb: { lat: -19.2333, lng: 17.7167 },
  Grootfontein: { lat: -19.5667, lng: 18.1167 },
  Ondangwa: { lat: -17.9167, lng: 15.95 },
  Oshakati: { lat: -17.7883, lng: 15.7044 },
  Rundu: { lat: -17.9333, lng: 19.7667 },
  Rehoboth: { lat: -23.3167, lng: 17.0833 },
  Mariental: { lat: -24.6333, lng: 17.9667 },
  Keetmanshoop: { lat: -26.5833, lng: 18.1333 },
  Gobabis: { lat: -22.45, lng: 18.9667 },
  "Katima Mulilo": { lat: -17.5, lng: 24.2667 },
  Lüderitz: { lat: -26.6481, lng: 15.1594 },
};
