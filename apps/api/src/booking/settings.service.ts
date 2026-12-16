import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { DB, type Database } from "../database/database.module.js";
import { rows, type Executor } from "./db.js";
import type { Rates } from "./pricing.js";

export interface BookingRules extends Rates {
  holdMinutes: number;
  salesCloseMinutes: number;
}

/** The settings staff change in the admin dashboard, with the starting values as fallbacks. */
const KEYS: Record<keyof BookingRules, [string, number]> = {
  depositRate: ["booking.deposit_rate", 0.25],
  commissionRate: ["booking.commission_rate", 0.1],
  holdMinutes: ["booking.hold_minutes", 10],
  salesCloseMinutes: ["sales.close_minutes_before", 30],
  doorToDoorCents: ["fees.door_to_door_cents", 5000],
  bagsIncludedPerSeat: ["fees.bags_included_per_seat", 1],
  extraBagCents: ["fees.extra_bag_cents", 3000],
  parcelCents: ["fees.parcel_cents", 3000],
};

/** What riders see: everything but LetsGo's commission and the sales cut-off. */
export interface PublicBookingSettings {
  depositRate: number;
  holdMinutes: number;
  doorToDoorCents: number;
  bagsIncludedPerSeat: number;
  extraBagCents: number;
  parcelCents: number;
}

@Injectable()
export class BookingSettingsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async rules(executor: Executor = this.db): Promise<BookingRules> {
    const keys = Object.values(KEYS).map(([key]) => key);
    const found = await rows<{ key: string; value: unknown }>(
      executor,
      sql`select key, value from public.settings
        where key in (${sql.join(
          keys.map((key) => sql`${key}`),
          sql`, `,
        )})`,
    );
    const byKey = new Map(found.map((row) => [row.key, Number(row.value)]));
    const entries = Object.entries(KEYS).map(([name, [key, fallback]]) => {
      const value = byKey.get(key);
      return [
        name,
        value !== undefined && Number.isFinite(value) ? value : fallback,
      ];
    });
    return Object.fromEntries(entries) as unknown as BookingRules;
  }

  async publicSettings(): Promise<PublicBookingSettings> {
    const r = await this.rules();
    return {
      depositRate: r.depositRate,
      holdMinutes: r.holdMinutes,
      doorToDoorCents: r.doorToDoorCents,
      bagsIncludedPerSeat: r.bagsIncludedPerSeat,
      extraBagCents: r.extraBagCents,
      parcelCents: r.parcelCents,
    };
  }
}
