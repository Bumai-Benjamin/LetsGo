/**
 * Seat booking between towns: what the rider app gets from the API and sends back.
 * Money is in whole cents (N$ 280 is 28000) and times are ISO strings.
 */

export interface Town {
  id: string;
  name: string;
  region: string;
  /** Departures from Windhoek this week, shown under popular towns. */
  tripsThisWeek?: number;
  /** The lowest seat price from Windhoek, for the popular towns on Home. */
  fromPriceCents?: number;
}

export type VehicleKind = "sedan" | "hatchback" | "minibus" | "bus";

export interface DepartureSummary {
  id: string;
  from: Town;
  to: Town;
  departsAt: string;
  arrivesAt: string;
  seatPriceCents: number;
  seatCount: number;
  seatsLeft: number;
  vehicle: {
    make: string;
    model: string;
    kind: VehicleKind;
    plate: string;
    seatLayout: string;
  };
  driver: { name: string; initials: string; rating: number; trips: number };
  pickupPoint: string;
  dropoffPoint: string;
  /** Whether riders may choose door to door on this departure. */
  doorToDoor: boolean;
  /** Minutes the driver says the departure is running late. */
  delayMinutes: number;
}

export interface Stop {
  name: string;
  /** Planned time at the stop. */
  at: string;
  /** How long the vehicle waits there, in minutes. */
  waitMinutes: number;
}

/**
 * A seat map row from the front of the vehicle: a number is a seat, "D" the driver,
 * "A" the aisle and null an empty space.
 */
export type SeatCell = number | "D" | "A" | null;

export interface DepartureDetail extends DepartureSummary {
  stops: Stop[];
  seatMap: SeatCell[][];
  /** Seats someone else has held or booked, or that the owner keeps off sale. */
  takenSeats: number[];
  features: string[];
}

export interface DepartureSearch {
  date: string;
  departures: DepartureSummary[];
  /** Days close to the one searched, with how many departures each has. */
  nearby: { date: string; count: number }[];
}

/** Rates and fees from the admin dashboard settings. */
export interface BookingSettings {
  depositRate: number;
  holdMinutes: number;
  doorToDoorCents: number;
  bagsIncludedPerSeat: number;
  extraBagCents: number;
  parcelCents: number;
}

export interface SeatHold {
  id: string;
  departureId: string;
  seats: number[];
  heldUntil: string;
}

export type StopChoice = { type: "point" } | { type: "door"; address: string };

export interface PassengerInput {
  seat: number;
  name: string;
  /** Required for everyone but the rider, who gets their ticket in the app. */
  phone?: string;
  isRider: boolean;
}

export interface BookingRequest {
  holdId: string;
  pickup: StopChoice;
  dropoff: StopChoice;
  bags: number;
  parcels: number;
  largeItems?: string;
  passengers: PassengerInput[];
}

export interface Price {
  fareCents: number;
  doorFeeCents: number;
  extraFeeCents: number;
  totalCents: number;
  depositCents: number;
  balanceCents: number;
  extraBags: number;
}

export type BookingStatus =
  "booked" | "boarded" | "completed" | "cancelled" | "no_show" | "refunded";

export interface Booking {
  id: string;
  reference: string;
  status: BookingStatus;
  departure: DepartureDetail;
  seats: number[];
  passengers: PassengerInput[];
  pickup: StopChoice;
  dropoff: StopChoice;
  bags: number;
  parcels: number;
  largeItems?: string;
  price: Price;
  cardLast4: string;
  bookedAt: string;
  /** Text the driver app checks at boarding; works without signal. */
  ticketCode: string;
  /**
   * The driver's number (E.164) so the rider can call them (FR-R-13). Sent only while the
   * booking is booked or boarded; never part of search results.
   */
  driverPhone?: string;
}

/** A point on the map, in degrees. */
export interface GeoPoint {
  lat: number;
  lng: number;
}

/** One town on the way, from where the rider boards to where they get off. */
export interface TrackingStop {
  name: string;
  position: GeoPoint;
  /** Planned time there, delay included. */
  at: string;
  waitMinutes: number;
  passed: boolean;
}

/** Where the vehicle was last heard from. */
export interface VehiclePosition {
  position: GeoPoint;
  /** Degrees clockwise from north. */
  heading: number;
  speedKmh: number;
  /** When the driver app sent this point. */
  at: string;
}

/**
 * Live trip progress for one booking (FR-R-12). not_started: before the driver sets off;
 * collecting: door-to-door pickups before departure; on_the_way: between towns; arrived.
 */
export interface Tracking {
  bookingId: string;
  state: "not_started" | "collecting" | "on_the_way" | "arrived";
  /** When the map starts showing the vehicle for this rider. */
  startsAt: string;
  /** Arrival estimate from the routing service, delay included. */
  arrivesAt: string;
  vehicle: VehiclePosition | null;
  /** Origin first, destination last. */
  stops: TrackingStop[];
}

/** What the phone sends when the rider presses Send alert (FR-R-16). */
export interface SosRequest {
  bookingId: string | null;
  /** The phone's position, or null without permission or a fix; the server then uses the vehicle's. */
  location: GeoPoint | null;
  raisedAt: string;
}

export interface SosAlert {
  id: string;
  status: "open" | "acknowledged" | "resolved";
  createdAt: string;
}
