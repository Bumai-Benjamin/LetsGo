import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { DB, type Database } from "../database/database.module.js";
import { iso, rows, type Executor } from "./db.js";
import { priceBooking } from "./pricing.js";
import { BookingSettingsService } from "./settings.service.js";

export interface SeatHold {
  id: string;
  departureId: string;
  seats: number[];
  heldUntil: string;
}

const holdSchema = z
  .object({
    departureId: z.uuid("Choose a trip"),
    seats: z
      .array(z.number().int().positive())
      .min(1, "Choose at least one seat")
      .max(14, "Choose 14 seats or fewer")
      .refine(
        (seats) => new Set(seats).size === seats.length,
        "Choose each seat once",
      ),
  })
  .strict();

const REFERENCE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** "LG-7KQ2": short enough to read out over the phone, without 0/O or 1/I. */
export function newReference(length = 4): string {
  let ref = "LG-";
  for (let i = 0; i < length; i += 1) {
    ref +=
      REFERENCE_LETTERS[Math.floor(Math.random() * REFERENCE_LETTERS.length)];
  }
  return ref;
}

export function invalidInput(error: z.ZodError): BadRequestException {
  return new BadRequestException({
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Check what you entered",
    details: { issues: z.flattenError(error).fieldErrors },
  });
}

/** The caller must have a rider profile, which PATCH /v1/me creates on sign-up. */
export async function requireRider(
  executor: Executor,
  userId: string,
): Promise<void> {
  const [rider] = await rows<{ user_id: string }>(
    executor,
    sql`select r.user_id from public.riders r join public.users u on u.id = r.user_id
      where r.user_id = ${userId}::uuid and u.status = 'active'`,
  );
  if (!rider) {
    throw new ForbiddenException({
      code: "PROFILE_NOT_FOUND",
      message: "Finish signing up to book seats",
    });
  }
}

/**
 * Lets go of unpaid holds that have run out, freeing their seats (FR-P-18). Runs every
 * minute, and for one departure just before anyone tries for its seats.
 */
export async function releaseExpiredHolds(
  executor: Executor,
  departureId?: string,
): Promise<number> {
  const released = await rows<{ id: string }>(
    executor,
    sql`
      update public.bookings set status = 'released', held_until = null, updated_at = now()
      where status = 'held' and held_until <= now()
        ${departureId ? sql`and departure_id = ${departureId}::uuid` : sql``}
      returning id`,
  );
  if (released.length === 0) return 0;
  const ids = sql.join(
    released.map((b) => sql`${b.id}::uuid`),
    sql`, `,
  );
  await executor.execute(sql`
    update public.seats set state = 'free', booking_id = null, held_until = null, updated_at = now()
    where booking_id in (${ids}) and state = 'held'`);
  await executor.execute(sql`
    insert into public.booking_events (booking_id, from_status, to_status, actor_type, details)
    select id, 'held', 'released', 'system', '{"reason": "hold_expired"}'::jsonb
    from public.bookings where id in (${ids})`);
  return released.length;
}

/** Releases one hold of this rider's, by id, if it is still a hold. */
async function releaseHold(
  executor: Executor,
  holdId: string,
  actor: string,
): Promise<void> {
  const [held] = await rows<{ id: string }>(
    executor,
    sql`
      update public.bookings set status = 'released', held_until = null, updated_at = now()
      where id = ${holdId}::uuid and status = 'held'
      returning id`,
  );
  if (!held) return;
  await executor.execute(sql`
    update public.seats set state = 'free', booking_id = null, held_until = null, updated_at = now()
    where booking_id = ${holdId}::uuid and state = 'held'`);
  await executor.execute(sql`
    insert into public.booking_events (booking_id, from_status, to_status, actor_type, actor_id, details)
    values (${holdId}::uuid, 'held', 'released', 'rider', ${actor}::uuid, '{"reason": "rider_let_go"}'::jsonb)`);
}

@Injectable()
export class HoldsService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger("Holds");
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly settings: BookingSettingsService,
  ) {}

  /** The sweep that catches every hold that ran out (SDD 8.1). */
  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.sweep(), 60_000);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(): Promise<number> {
    try {
      return await this.db.transaction((tx) => releaseExpiredHolds(tx));
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : error);
      return 0;
    }
  }

  /**
   * POST /v1/holds (holdSeats): in one transaction, lock the chosen seats, check each is
   * free, and hold them as a booking in "held" for the hold time (FR-P-17). If any seat is
   * taken, nothing is held and the answer names the seats that went (FR-R-31).
   */
  async hold(
    userId: string,
    body: unknown,
    requestKey: string,
  ): Promise<SeatHold> {
    const parsed = holdSchema.safeParse(body ?? {});
    if (!parsed.success) throw invalidInput(parsed.error);
    const { departureId } = parsed.data;
    const seats = [...parsed.data.seats].sort((a, b) => a - b);

    return this.db.transaction(async (tx) => {
      await requireRider(tx, userId);

      // A retry of the same request gets the same hold.
      const [again] = await rows<{
        id: string;
        status: string;
        held_until: Date | null;
        departure_id: string;
      }>(
        tx,
        sql`select id, status, held_until, departure_id from public.bookings
          where rider_id = ${userId}::uuid and idempotency_key = ${requestKey}`,
      );
      if (again) {
        if (again.status !== "held" || !again.held_until) {
          throw new ConflictException({
            code: "HOLD_EXPIRED",
            message: "Your seats were let go. Pick seats again.",
          });
        }
        const held = await rows<{ seat_number: number }>(
          tx,
          sql`select seat_number from public.seats where booking_id = ${again.id}::uuid order by seat_number`,
        );
        return {
          id: again.id,
          departureId: again.departure_id,
          seats: held.map((s) => s.seat_number),
          heldUntil: iso(again.held_until),
        };
      }

      const rules = await this.settings.rules(tx);
      const [departure] = await rows<{
        seat_price_cents: number;
        seat_count: number;
        on_sale: boolean;
      }>(
        tx,
        sql`select seat_price_cents, seat_count,
            (status = 'scheduled' and sales_stopped_at is null
              and departs_at > now() + make_interval(mins => ${rules.salesCloseMinutes}::int)) as on_sale
          from public.departures where id = ${departureId}::uuid`,
      );
      if (!departure) {
        throw new NotFoundException({
          code: "DEPARTURE_NOT_FOUND",
          message: "This trip isn't available",
        });
      }
      if (!departure.on_sale) {
        throw new ConflictException({
          code: "SALES_CLOSED",
          message: "Seats on this trip are no longer on sale",
        });
      }
      if (seats.some((seat) => seat > departure.seat_count)) {
        throw new BadRequestException({
          code: "INVALID_SEAT",
          message: "That seat isn't on this vehicle",
        });
      }

      // One hold per rider: choosing seats again lets the last ones go.
      const mine = await rows<{ id: string }>(
        tx,
        sql`select id from public.bookings where rider_id = ${userId}::uuid and status = 'held'`,
      );
      for (const { id } of mine) await releaseHold(tx, id, userId);
      await releaseExpiredHolds(tx, departureId);

      // Row locks in seat order, so two riders after the same seats queue instead of deadlocking.
      const list = sql.join(
        seats.map((seat) => sql`${seat}::smallint`),
        sql`, `,
      );
      const locked = await rows<{ seat_number: number; state: string }>(
        tx,
        sql`select seat_number, state from public.seats
          where departure_id = ${departureId}::uuid and seat_number in (${list})
          order by seat_number for update`,
      );
      if (locked.length !== seats.length) {
        throw new BadRequestException({
          code: "INVALID_SEAT",
          message: "That seat isn't on this vehicle",
        });
      }
      const taken = locked
        .filter((s) => s.state !== "free")
        .map((s) => s.seat_number);
      if (taken.length > 0) {
        throw new ConflictException({
          code: "SEAT_TAKEN",
          message:
            taken.length === 1
              ? `Seat ${taken[0]} was just taken`
              : `Seats ${taken.join(", ")} were just taken`,
          seats: taken,
        });
      }

      const price = priceBooking(rules, {
        seatPriceCents: departure.seat_price_cents,
        seats: seats.length,
        pickup: "point",
        dropoff: "point",
        bags: 0,
        parcels: 0,
      });
      let booking: { id: string; held_until: Date } | undefined;
      for (let attempt = 0; attempt < 5 && !booking; attempt += 1) {
        const reference = newReference(attempt < 3 ? 4 : 6);
        [booking] = await rows<{ id: string; held_until: Date }>(
          tx,
          sql`
            insert into public.bookings (
              reference, rider_id, departure_id, status, held_until, bags, parcels, seat_count,
              fare_cents, deposit_rate, commission_rate, deposit_cents, commission_cents,
              balance_cents, idempotency_key)
            values (
              ${reference}, ${userId}::uuid, ${departureId}::uuid, 'held',
              now() + make_interval(mins => ${rules.holdMinutes}::int), 0, 0, ${seats.length},
              ${price.fareCents}, ${rules.depositRate}, ${rules.commissionRate}, ${price.depositCents},
              ${price.commissionCents}, ${price.balanceCents}, ${requestKey})
            on conflict (reference) do nothing
            returning id, held_until`,
        );
      }
      if (!booking) throw new Error("Couldn't make a booking reference");

      await tx.execute(sql`
        update public.seats
        set state = 'held', booking_id = ${booking.id}::uuid, held_until = ${booking.held_until}, updated_at = now()
        where departure_id = ${departureId}::uuid and seat_number in (${list})`);
      await tx.execute(sql`
        insert into public.booking_events (booking_id, to_status, actor_type, actor_id, details)
        values (${booking.id}::uuid, 'held', 'rider', ${userId}::uuid, ${JSON.stringify({ seats })}::jsonb)`);

      return {
        id: booking.id,
        departureId,
        seats,
        heldUntil: iso(booking.held_until),
      };
    });
  }

  /** DELETE /v1/holds/{holdId} (releaseHold): lets the seats go. Done twice is still done. */
  async release(userId: string, holdId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/i.test(holdId)) return;
    await this.db.transaction(async (tx) => {
      const [mine] = await rows<{ id: string }>(
        tx,
        sql`select id from public.bookings
          where id = ${holdId}::uuid and rider_id = ${userId}::uuid for update`,
      );
      if (mine) await releaseHold(tx, holdId, userId);
    });
  }
}
