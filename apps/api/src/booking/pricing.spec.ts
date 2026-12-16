import { describe, expect, it } from "vitest";
import { priceBooking, type Rates } from "./pricing.js";

const rates: Rates = {
  depositRate: 0.25,
  commissionRate: 0.1,
  doorToDoorCents: 5000,
  bagsIncludedPerSeat: 1,
  extraBagCents: 3000,
  parcelCents: 3000,
};

describe("priceBooking", () => {
  it("takes a 25% deposit on the seat fares, with LetsGo's 10% out of it", () => {
    const price = priceBooking(rates, {
      seatPriceCents: 28000,
      seats: 2,
      pickup: "point",
      dropoff: "point",
      bags: 2,
      parcels: 0,
    });
    expect(price).toEqual({
      fareCents: 56000,
      doorFeeCents: 0,
      extraFeeCents: 0,
      totalCents: 56000,
      depositCents: 14000,
      commissionCents: 5600,
      balanceCents: 42000,
      extraBags: 0,
    });
  });

  it("puts door to door, extra bags and parcels on the balance, not the deposit", () => {
    const price = priceBooking(rates, {
      seatPriceCents: 28000,
      seats: 1,
      pickup: "door",
      dropoff: "door",
      bags: 3,
      parcels: 1,
    });
    expect(price.doorFeeCents).toBe(10000);
    expect(price.extraBags).toBe(2);
    expect(price.extraFeeCents).toBe(9000);
    expect(price.depositCents).toBe(7000);
    expect(price.totalCents).toBe(28000 + 10000 + 9000);
    expect(price.balanceCents).toBe(price.totalCents - 7000);
  });

  it("never takes more commission than the deposit", () => {
    const price = priceBooking(
      { ...rates, depositRate: 0.05, commissionRate: 0.1 },
      {
        seatPriceCents: 10000,
        seats: 1,
        pickup: "point",
        dropoff: "point",
        bags: 0,
        parcels: 0,
      },
    );
    expect(price.commissionCents).toBe(price.depositCents);
  });

  it("rounds a deposit to the cent", () => {
    const price = priceBooking(
      { ...rates, depositRate: 0.333 },
      {
        seatPriceCents: 10001,
        seats: 1,
        pickup: "point",
        dropoff: "point",
        bags: 0,
        parcels: 0,
      },
    );
    expect(price.depositCents).toBe(3330);
  });
});
