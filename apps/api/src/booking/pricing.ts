/** Money for one booking. Amounts are always worked out here; the apps only show them (SDD 8). */

export interface Rates {
  depositRate: number;
  commissionRate: number;
  doorToDoorCents: number;
  bagsIncludedPerSeat: number;
  extraBagCents: number;
  parcelCents: number;
}

export interface PriceInput {
  seatPriceCents: number;
  seats: number;
  pickup: "point" | "door";
  dropoff: "point" | "door";
  bags: number;
  parcels: number;
}

export interface Price {
  fareCents: number;
  doorFeeCents: number;
  extraFeeCents: number;
  totalCents: number;
  /** Paid by card when booking: a share of the seat fares only. */
  depositCents: number;
  /** LetsGo's share of the seat fares, taken from the deposit (FR-P-23). */
  commissionCents: number;
  /** Paid to the driver at boarding: everything but the deposit. */
  balanceCents: number;
  extraBags: number;
}

export function priceBooking(rates: Rates, input: PriceInput): Price {
  const fareCents = input.seatPriceCents * input.seats;
  const doors =
    (input.pickup === "door" ? 1 : 0) + (input.dropoff === "door" ? 1 : 0);
  const doorFeeCents = doors * rates.doorToDoorCents;
  const extraBags = Math.max(
    0,
    input.bags - input.seats * rates.bagsIncludedPerSeat,
  );
  const extraFeeCents =
    extraBags * rates.extraBagCents + input.parcels * rates.parcelCents;
  const depositCents = Math.round(fareCents * rates.depositRate);
  const commissionCents = Math.min(
    depositCents,
    Math.round(fareCents * rates.commissionRate),
  );
  const totalCents = fareCents + doorFeeCents + extraFeeCents;
  return {
    fareCents,
    doorFeeCents,
    extraFeeCents,
    totalCents,
    depositCents,
    commissionCents,
    balanceCents: totalCents - depositCents,
    extraBags,
  };
}
