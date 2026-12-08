import { addDays, formatDuration, formatCountdown, monthGrid } from "../dates";
import {
  formatMoney,
  listSeats,
  luggageLabel,
  priceBooking,
  seatLabel,
} from "../pricing";
import {
  sampleDeparture,
  sampleDepartures,
  sampleSettings,
} from "../sample-trips";

describe("priceBooking", () => {
  it("matches the design: 2 seats, door-to-door pickup, 2 bags and 1 parcel", () => {
    const price = priceBooking(sampleSettings, {
      seatPriceCents: 28000,
      seats: 2,
      pickup: "door",
      dropoff: "point",
      bags: 2,
      parcels: 1,
    });
    expect(price).toEqual({
      fareCents: 56000,
      doorFeeCents: 5000,
      extraFeeCents: 3000,
      totalCents: 64000,
      depositCents: 14000,
      balanceCents: 50000,
      extraBags: 0,
    });
  });

  it("takes the deposit from seat fares only, never from fees", () => {
    const price = priceBooking(sampleSettings, {
      seatPriceCents: 28000,
      seats: 1,
      pickup: "door",
      dropoff: "door",
      bags: 3,
      parcels: 2,
    });
    expect(price.depositCents).toBe(7000);
    expect(price.doorFeeCents).toBe(10000);
    // 1 bag is included with the seat; 2 extra bags and 2 parcels at N$ 30.
    expect(price.extraBags).toBe(2);
    expect(price.extraFeeCents).toBe(12000);
    expect(price.balanceCents).toBe(28000 - 7000 + 10000 + 12000);
  });

  it("follows the deposit rate set by staff", () => {
    const price = priceBooking(
      { ...sampleSettings, depositRate: 0.3 },
      { seatPriceCents: 35000, seats: 1 },
    );
    expect(price.depositCents).toBe(10500);
    expect(price.balanceCents).toBe(24500);
  });
});

describe("labels", () => {
  it("formats money the way riders read it", () => {
    expect(formatMoney(28000)).toBe("N$ 280");
    expect(formatMoney(336000)).toBe("N$ 3,360");
    expect(formatMoney(4550)).toBe("N$ 45.50");
  });

  it("names seats and luggage", () => {
    expect(listSeats([7, 6])).toBe("6 and 7");
    expect(listSeats([3, 5, 4])).toBe("3, 4 and 5");
    expect(seatLabel([6])).toBe("Seat 6");
    expect(seatLabel([6, 7])).toBe("Seats 6 and 7");
    expect(luggageLabel(2, 1)).toBe("2 bags, 1 parcel");
    expect(luggageLabel(0, 0)).toBe("No bags or parcels");
    expect(luggageLabel(4, 0)).toBe("4+ bags");
  });

  it("formats durations, countdowns and calendar weeks", () => {
    expect(formatDuration("2026-12-04T05:00:00Z", "2026-12-04T09:30:00Z")).toBe(
      "4h 30m",
    );
    expect(formatDuration("2026-12-04T05:00:00Z", "2026-12-04T09:00:00Z")).toBe(
      "4h",
    );
    expect(formatCountdown(582_000)).toBe("9:42");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    const december = monthGrid(2026, 11);
    // 1 December 2026 is a Tuesday, so Monday is blank.
    expect(december[0]).toEqual([
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });
});

describe("sample departures", () => {
  const friday = "2026-12-04";

  it("has the 07:00 to Swakopmund from the designs, with 6 of 14 seats left", () => {
    const list = sampleDepartures("windhoek", "swakopmund", friday);
    expect(list).toHaveLength(4);
    const seven = list[1]!;
    expect(seven.vehicle.plate).toBe("N 4567 W");
    expect(seven.seatsLeft).toBe(6);
    expect(seven.seatPriceCents).toBe(28000);
    expect(sampleDeparture(seven.id)?.driver.name).toBe("Petrus N.");
  });

  it("has no Sunday trips to Swakopmund, to show the empty day", () => {
    expect(sampleDepartures("windhoek", "swakopmund", "2026-12-06")).toEqual(
      [],
    );
  });

  it("runs routes both ways and nothing between towns without a route", () => {
    expect(
      sampleDepartures("swakopmund", "windhoek", friday).length,
    ).toBeGreaterThan(0);
    expect(sampleDepartures("rundu", "luderitz", friday)).toEqual([]);
  });
});
