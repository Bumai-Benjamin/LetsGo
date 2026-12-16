import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { DB, type Database } from "../database/database.module.js";
import { iso, rows, type Executor } from "./db.js";
import {
  type DepartureDetail,
  DeparturesService,
} from "./departures.service.js";
import { invalidInput, requireRider } from "./holds.service.js";
import { PAYMENT_GATEWAY, type PaymentGateway } from "./payments.js";
import { priceBooking } from "./pricing.js";
import { BookingSettingsService } from "./settings.service.js";
import { TICKET_SIGNER, TicketSigner } from "./tickets.js";

type StopChoice = { type: "point" } | { type: "door"; address: string };

export interface PassengerView {
  seat: number;
  name: string;
  phone?: string;
  isRider: boolean;
}

/** The Booking object from the API spec. */
export interface BookingView {
  id: string;
  reference: string;
  status:
    "booked" | "boarded" | "completed" | "cancelled" | "no_show" | "refunded";
  departure: DepartureDetail;
  seats: number[];
  passengers: PassengerView[];
  pickup: StopChoice;
  dropoff: StopChoice;
  bags: number;
  parcels: number;
  largeItems?: string;
  price: {
    fareCents: number;
    doorFeeCents: number;
    extraFeeCents: number;
    totalCents: number;
    depositCents: number;
    balanceCents: number;
    extraBags: number;
  };
  cardLast4: string;
  bookedAt: string;
  ticketCode: string;
  driverPhone?: string;
}

const E164 = /^\+[1-9][0-9]{7,14}$/;

const stopSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("point") }).strict(),
  z
    .object({
      type: z.literal("door"),
      address: z
        .string()
        .trim()
        .min(5, "Enter the full address")
        .max(200, "Keep the address under 200 characters"),
    })
    .strict(),
]);

const bookSchema = z
  .object({
    holdId: z.uuid("Pick seats first"),
    pickup: stopSchema,
    dropoff: stopSchema,
    bags: z.number().int().min(0).max(20, "Call LetsGo for more than 20 bags"),
    parcels: z
      .number()
      .int()
      .min(0)
      .max(20, "Call LetsGo for more than 20 parcels"),
    largeItems: z
      .string()
      .trim()
      .max(200, "Keep it under 200 characters")
      .optional(),
    passengers: z
      .array(
        z
          .object({
            seat: z.number().int().positive(),
            name: z
              .string()
              .trim()
              .min(1, "Enter each passenger's name")
              .max(80),
            phone: z
              .string()
              .regex(E164, "Enter a valid phone number")
              .optional(),
            isRider: z.boolean(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

/** Statuses a rider sees; held and released are holds, not bookings. */
const VISIBLE = sql`('booked', 'boarded', 'completed', 'cancelled', 'no_show', 'refunded')`;

interface BookingRow {
  id: string;
  reference: string;
  status: BookingView["status"];
  departure_id: string;
  pickup_type: "point" | "door";
  pickup_address: string | null;
  dropoff_type: "point" | "door";
  dropoff_address: string | null;
  bags: number;
  parcels: number;
  large_items: string | null;
  fare_cents: number;
  door_fee_cents: number;
  extra_fee_cents: number;
  deposit_cents: number;
  balance_cents: number;
  seat_count: number;
  deposit_rate: string;
  booked_at: Date | null;
  ticket_signature: string | null;
  card_last4: string | null;
  driver_phone: string | null;
  bags_included: number;
}

@Injectable()
export class BookingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly settings: BookingSettingsService,
    private readonly departures: DeparturesService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    @Inject(TICKET_SIGNER) private readonly signer: TicketSigner,
  ) {}

  /**
   * POST /v1/bookings (createBooking): prices the held seats on the server, charges the
   * deposit, and turns the hold into a booking with a reference and a signed ticket
   * (SDD 8.2). A retry with the same Idempotency-Key never charges twice.
   */
  async book(
    userId: string,
    body: unknown,
    requestKey: string,
  ): Promise<BookingView> {
    const parsed = bookSchema.safeParse(body ?? {});
    if (!parsed.success) throw invalidInput(parsed.error);
    const input = parsed.data;
    // Keys are the rider's own; two riders can't collide on one.
    const payKey = `${userId}:${requestKey}`;

    const [earlier] = await rows<{
      booking_id: string;
      status: string;
      failure_reason: string | null;
    }>(
      this.db,
      sql`select p.booking_id, p.status, p.failure_reason from public.payments p
        join public.bookings b on b.id = p.booking_id
        where p.idempotency_key = ${payKey} and b.rider_id = ${userId}::uuid`,
    );
    if (earlier?.status === "succeeded")
      return this.view(userId, earlier.booking_id);
    if (earlier?.status === "failed")
      throw this.declined(earlier.failure_reason);

    // 1. Check and price the booking, and open the payment, while holding the seats.
    const opened = await this.db.transaction(async (tx) => {
      await requireRider(tx, userId);
      const [hold] = await rows<{
        id: string;
        reference: string;
        status: string;
        departure_id: string;
        seat_price_cents: number;
        door_to_door: boolean;
        departure_open: boolean;
      }>(
        tx,
        sql`select b.id, b.reference, b.status, b.departure_id, d.seat_price_cents, d.door_to_door,
            (d.status in ('scheduled', 'sales_closed') and d.departs_at > now()) as departure_open
          from public.bookings b join public.departures d on d.id = b.departure_id
          where b.id = ${input.holdId}::uuid and b.rider_id = ${userId}::uuid
          for update of b`,
      );
      if (!hold) {
        throw new NotFoundException({
          code: "HOLD_NOT_FOUND",
          message: "Pick seats first",
        });
      }
      if (hold.status === "booked")
        return { kind: "booked", bookingId: hold.id } as const;
      if (hold.status !== "held") {
        throw new ConflictException({
          code: "HOLD_EXPIRED",
          message: "Your seats were let go. Pick seats again.",
        });
      }
      if (!hold.departure_open) {
        throw new ConflictException({
          code: "SALES_CLOSED",
          message: "This trip has left or been called off",
        });
      }

      const seats = (
        await rows<{ seat_number: number }>(
          tx,
          sql`select seat_number from public.seats where booking_id = ${hold.id}::uuid order by seat_number`,
        )
      ).map((s) => s.seat_number);
      const named = [...input.passengers]
        .map((p) => p.seat)
        .sort((a, b) => a - b);
      if (named.join() !== seats.join()) {
        throw new BadRequestException({
          code: "PASSENGERS_DONT_MATCH",
          message: "Add one passenger for each seat",
        });
      }
      if (input.passengers.filter((p) => p.isRider).length !== 1) {
        throw new BadRequestException({
          code: "PASSENGERS_DONT_MATCH",
          message: "Mark which seat is yours",
        });
      }
      if (input.passengers.some((p) => !p.isRider && !p.phone)) {
        throw new BadRequestException({
          code: "PHONE_REQUIRED",
          message:
            "Add a phone number for each other passenger, so their ticket reaches them",
        });
      }
      if (
        !hold.door_to_door &&
        (input.pickup.type === "door" || input.dropoff.type === "door")
      ) {
        throw new BadRequestException({
          code: "DOOR_TO_DOOR_UNAVAILABLE",
          message: "This trip doesn't offer door to door",
        });
      }

      const rules = await this.settings.rules(tx);
      const price = priceBooking(rules, {
        seatPriceCents: hold.seat_price_cents,
        seats: seats.length,
        pickup: input.pickup.type,
        dropoff: input.dropoff.type,
        bags: input.bags,
        parcels: input.parcels,
      });
      const address = (stop: StopChoice) =>
        stop.type === "door" ? stop.address : null;
      // A little longer, so the hold can't run out while the card is being charged.
      await tx.execute(sql`
        update public.bookings set
          pickup_type = ${input.pickup.type}, pickup_address = ${address(input.pickup)},
          dropoff_type = ${input.dropoff.type}, dropoff_address = ${address(input.dropoff)},
          bags = ${input.bags}, parcels = ${input.parcels}, large_items = ${input.largeItems || null},
          fare_cents = ${price.fareCents}, door_fee_cents = ${price.doorFeeCents},
          extra_fee_cents = ${price.extraFeeCents}, deposit_rate = ${rules.depositRate},
          commission_rate = ${rules.commissionRate}, deposit_cents = ${price.depositCents},
          commission_cents = ${price.commissionCents}, balance_cents = ${price.balanceCents},
          held_until = greatest(held_until, now() + interval '5 minutes'), updated_at = now()
        where id = ${hold.id}::uuid`);
      const [payment] = await rows<{ id: string }>(
        tx,
        sql`insert into public.payments (booking_id, amount_cents, provider, idempotency_key)
          values (${hold.id}::uuid, ${price.depositCents}, ${this.gateway.name}, ${payKey})
          returning id`,
      );
      return {
        kind: "opened",
        bookingId: hold.id,
        reference: hold.reference,
        seats,
        paymentId: payment!.id,
        deposit: price.depositCents,
      } as const;
    });
    if (opened.kind === "booked") return this.view(userId, opened.bookingId);

    // 2. Charge the card, outside the transaction so no seat stays locked while we wait.
    const charge = await this.gateway.charge({
      bookingId: opened.bookingId,
      reference: opened.reference,
      amountCents: opened.deposit,
      idempotencyKey: payKey,
    });

    // 3. Record the outcome. A provider's confirmation (webhook) will call the same step.
    if (charge.status === "failed") {
      await this.db.execute(sql`
        update public.payments set status = 'failed', failure_reason = ${charge.reason}
        where id = ${opened.paymentId}::uuid`);
      throw this.declined(charge.reason);
    }
    await this.db.transaction(async (tx) => {
      const [booking] = await rows<{ status: string }>(
        tx,
        sql`select status from public.bookings where id = ${opened.bookingId}::uuid for update`,
      );
      await tx.execute(sql`
        update public.payments set status = 'succeeded', provider_ref = ${charge.providerRef},
          card_last4 = ${charge.cardLast4}, settled_at = now()
        where id = ${opened.paymentId}::uuid`);
      if (booking?.status !== "held") {
        // Paid after the hold was lost: give the deposit back (SDD 8.2).
        const refund = await this.gateway.refund({
          providerRef: charge.providerRef,
          amountCents: opened.deposit,
          idempotencyKey: `${payKey}:refund`,
        });
        await tx.execute(sql`
          insert into public.refunds (payment_id, amount_cents, reason, status, provider_ref, settled_at)
          values (${opened.paymentId}::uuid, ${opened.deposit}, 'paid_after_hold', 'succeeded', ${refund.providerRef}, now())`);
        await tx.execute(
          sql`update public.payments set status = 'refunded' where id = ${opened.paymentId}::uuid`,
        );
        return;
      }
      for (const p of input.passengers) {
        await tx.execute(sql`
          insert into public.booking_passengers (booking_id, departure_id, seat_number, name, phone, is_rider)
          values (${opened.bookingId}::uuid, (select departure_id from public.bookings where id = ${opened.bookingId}::uuid),
            ${p.seat}, ${p.name}, ${p.isRider ? null : (p.phone ?? null)}, ${p.isRider})`);
      }
      await tx.execute(sql`
        update public.seats set state = 'booked', held_until = null, updated_at = now()
        where booking_id = ${opened.bookingId}::uuid`);
      const [departure] = await rows<{ departure_id: string }>(
        tx,
        sql`select departure_id from public.bookings where id = ${opened.bookingId}::uuid`,
      );
      const signature = this.signer.signature(
        opened.reference,
        opened.seats,
        departure!.departure_id,
      );
      await tx.execute(sql`
        update public.bookings set status = 'booked', held_until = null, booked_at = now(),
          ticket_signature = ${signature}, updated_at = now()
        where id = ${opened.bookingId}::uuid`);
      await tx.execute(sql`
        insert into public.booking_events (booking_id, from_status, to_status, actor_type, actor_id, details)
        values (${opened.bookingId}::uuid, 'held', 'booked', 'rider', ${userId}::uuid,
          ${JSON.stringify({ paymentId: opened.paymentId })}::jsonb)`);
    });

    const [after] = await rows<{ status: string }>(
      this.db,
      sql`select status from public.bookings where id = ${opened.bookingId}::uuid`,
    );
    if (after?.status !== "booked") {
      throw new ConflictException({
        code: "HOLD_EXPIRED",
        message:
          "Your seats were let go before the payment came through. Your deposit has been refunded.",
      });
    }
    return this.view(userId, opened.bookingId);
  }

  /** GET /v1/bookings (listMyBookings): soonest departure first. */
  async list(userId: string): Promise<BookingView[]> {
    const ids = await rows<{ id: string }>(
      this.db,
      sql`select b.id from public.bookings b join public.departures d on d.id = b.departure_id
        where b.rider_id = ${userId}::uuid and b.status in ${VISIBLE}
        order by d.departs_at, b.created_at`,
    );
    return Promise.all(ids.map(({ id }) => this.view(userId, id)));
  }

  /** GET /v1/bookings/{id} (getBooking): only the rider's own. */
  async get(userId: string, id: string): Promise<BookingView> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw this.notFound();
    return this.view(userId, id);
  }

  /**
   * POST /v1/bookings/{id}/cancel (cancelBooking): until the trip leaves. The deposit is
   * kept, nothing more is charged, and the seats go back on sale (FR-R-39).
   */
  async cancel(userId: string, id: string): Promise<BookingView> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw this.notFound();
    await this.db.transaction(async (tx) => {
      const [booking] = await rows<{ status: string; left: boolean }>(
        tx,
        sql`select b.status,
            (d.status in ('on_the_road', 'arrived') or d.departs_at <= now()) as left
          from public.bookings b join public.departures d on d.id = b.departure_id
          where b.id = ${id}::uuid and b.rider_id = ${userId}::uuid and b.status in ${VISIBLE}
          for update of b`,
      );
      if (!booking) throw this.notFound();
      if (booking.status === "cancelled") return;
      if (booking.status !== "booked") {
        throw new ConflictException({
          code: "NOT_CANCELLABLE",
          message: "This booking can't be cancelled",
        });
      }
      if (booking.left) {
        throw new ConflictException({
          code: "TOO_LATE",
          message: "This trip has already left",
        });
      }
      await tx.execute(sql`
        update public.bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = 'rider',
          updated_at = now()
        where id = ${id}::uuid`);
      await tx.execute(sql`
        update public.booking_passengers set released_at = now()
        where booking_id = ${id}::uuid and released_at is null`);
      await tx.execute(sql`
        update public.seats set state = 'free', booking_id = null, held_until = null, updated_at = now()
        where booking_id = ${id}::uuid`);
      await tx.execute(sql`
        insert into public.booking_events (booking_id, from_status, to_status, actor_type, actor_id)
        values (${id}::uuid, 'booked', 'cancelled', 'rider', ${userId}::uuid)`);
    });
    return this.view(userId, id);
  }

  /** POST /v1/seat-alerts (createSeatAlert): tell the rider when a seat opens. */
  async alertWhenSeatOpens(userId: string, body: unknown): Promise<void> {
    const parsed = z
      .object({ departureId: z.uuid("Choose a trip") })
      .strict()
      .safeParse(body ?? {});
    if (!parsed.success) throw invalidInput(parsed.error);
    await requireRider(this.db, userId);
    const [departure] = await rows<{ id: string }>(
      this.db,
      sql`select id from public.departures where id = ${parsed.data.departureId}::uuid`,
    );
    if (!departure) {
      throw new NotFoundException({
        code: "DEPARTURE_NOT_FOUND",
        message: "This trip isn't available",
      });
    }
    await this.db.execute(sql`
      insert into public.seat_alerts (rider_id, departure_id)
      values (${userId}::uuid, ${parsed.data.departureId}::uuid)
      on conflict (rider_id, departure_id) do nothing`);
  }

  /** The Booking object, as the rider sees it. */
  async view(
    userId: string,
    id: string,
    executor: Executor = this.db,
  ): Promise<BookingView> {
    const [b] = await rows<BookingRow>(
      executor,
      sql`
        select b.*, p.card_last4,
          (case when b.status in ('booked', 'boarded')
            then coalesce(du.phone, ou.phone) end) as driver_phone,
          coalesce((select (value #>> '{}')::int from public.settings
            where key = 'fees.bags_included_per_seat'), 1) as bags_included
        from public.bookings b
        join public.departures d on d.id = b.departure_id
        join public.users ou on ou.id = d.owner_id
        left join public.users du on du.id = d.driver_id
        left join lateral (
          select card_last4 from public.payments
          where booking_id = b.id and status in ('succeeded', 'refunded')
          order by settled_at desc nulls last limit 1) p on true
        where b.id = ${id}::uuid and b.rider_id = ${userId}::uuid and b.status in ${VISIBLE}`,
    );
    if (!b) throw this.notFound();
    const passengers = await rows<{
      seat_number: number;
      name: string;
      phone: string | null;
      is_rider: boolean;
    }>(
      executor,
      sql`select seat_number, name, phone, is_rider from public.booking_passengers
        where booking_id = ${id}::uuid order by seat_number`,
    );
    const departure = await this.departures.detail(b.departure_id, executor);
    const seats = passengers.map((p) => p.seat_number);
    const stop = (
      type: "point" | "door",
      address: string | null,
    ): StopChoice =>
      type === "door"
        ? { type: "door", address: address ?? "" }
        : { type: "point" };
    return {
      id: b.id,
      reference: b.reference,
      status: b.status,
      departure,
      seats,
      passengers: passengers.map((p) => ({
        seat: p.seat_number,
        name: p.name,
        ...(p.phone ? { phone: p.phone } : {}),
        isRider: p.is_rider,
      })),
      pickup: stop(b.pickup_type, b.pickup_address),
      dropoff: stop(b.dropoff_type, b.dropoff_address),
      bags: b.bags,
      parcels: b.parcels,
      ...(b.large_items ? { largeItems: b.large_items } : {}),
      price: {
        fareCents: b.fare_cents,
        doorFeeCents: b.door_fee_cents,
        extraFeeCents: b.extra_fee_cents,
        totalCents: b.fare_cents + b.door_fee_cents + b.extra_fee_cents,
        depositCents: b.deposit_cents,
        balanceCents: b.balance_cents,
        extraBags: Math.max(0, b.bags - b.seat_count * b.bags_included),
      },
      cardLast4: b.card_last4 ?? "",
      bookedAt: iso(b.booked_at ?? new Date()),
      ticketCode: b.ticket_signature
        ? TicketSigner.code(
            b.reference,
            seats,
            b.departure_id,
            b.ticket_signature,
          )
        : "",
      ...(b.driver_phone ? { driverPhone: b.driver_phone } : {}),
    };
  }

  private declined(reason: string | null) {
    return new HttpException(
      {
        code: "PAYMENT_DECLINED",
        message: reason
          ? `The card was declined: ${reason}`
          : "The card was declined",
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }

  private notFound() {
    return new NotFoundException({
      code: "BOOKING_NOT_FOUND",
      message: "We couldn't find that booking",
    });
  }
}
