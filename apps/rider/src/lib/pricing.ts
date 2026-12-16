import type { BookingSettings, Price, StopChoice } from "./booking-types";

/** "N$ 280", "N$ 3,360", "N$ 45.50". */
export function formatMoney(cents: number): string {
  const whole = Math.trunc(Math.abs(cents) / 100);
  const part = Math.abs(cents) % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = cents < 0 ? "-" : "";
  return `${sign}N$ ${grouped}${part ? `.${String(part).padStart(2, "0")}` : ""}`;
}

export interface PriceInput {
  seatPriceCents: number;
  seats: number;
  pickup?: StopChoice["type"];
  dropoff?: StopChoice["type"];
  bags?: number;
  parcels?: number;
}

/**
 * What a booking costs (FR-P-22). The deposit is the set share of the seat fares only;
 * door-to-door, extra bag and parcel fees are paid with the rest at boarding.
 * The server works this out again and its figures are the ones charged.
 */
export function priceBooking(
  settings: BookingSettings,
  input: PriceInput,
): Price {
  const fareCents = input.seatPriceCents * input.seats;
  const doors =
    (input.pickup === "door" ? 1 : 0) + (input.dropoff === "door" ? 1 : 0);
  const doorFeeCents = doors * settings.doorToDoorCents;
  const extraBags = Math.max(
    0,
    (input.bags ?? 0) - input.seats * settings.bagsIncludedPerSeat,
  );
  const extraFeeCents =
    extraBags * settings.extraBagCents +
    (input.parcels ?? 0) * settings.parcelCents;
  const depositCents = Math.round(fareCents * settings.depositRate);
  const totalCents = fareCents + doorFeeCents + extraFeeCents;
  return {
    fareCents,
    doorFeeCents,
    extraFeeCents,
    totalCents,
    depositCents,
    balanceCents: totalCents - depositCents,
    extraBags,
  };
}

/** "6", "6 and 7", "3, 4 and 5". */
export function listSeats(seats: number[]): string {
  const sorted = [...seats].sort((a, b) => a - b).map(String);
  if (sorted.length <= 1) return sorted.join("");
  return `${sorted.slice(0, -1).join(", ")} and ${sorted[sorted.length - 1]}`;
}

/** "Seat 6", "Seats 6 and 7". */
export function seatLabel(seats: number[]): string {
  return `${seats.length === 1 ? "Seat" : "Seats"} ${listSeats(seats)}`;
}

/** "2 bags, 1 parcel", "No bags or parcels". */
export function luggageLabel(bags: number, parcels: number): string {
  if (bags === 0 && parcels === 0) return "No bags or parcels";
  const parts: string[] = [];
  if (bags > 0)
    parts.push(`${bags >= 4 ? "4+" : bags} ${bags === 1 ? "bag" : "bags"}`);
  if (parcels > 0)
    parts.push(
      `${parcels >= 4 ? "4+" : parcels} ${parcels === 1 ? "parcel" : "parcels"}`,
    );
  return parts.join(", ");
}
