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
