// Seat booking end to end against a real database with the Supabase migrations applied:
// search, holds (and two riders after one seat), the deposit, tickets and cancelling.
// Runs in CI, and locally when TEST_DATABASE_URL is set.
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
} from "jose";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type {
  ChargeRequest,
  ChargeResult,
  PaymentGateway,
} from "../src/booking/payments.js";
import type { TicketSigner } from "../src/booking/tickets.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const ISSUER = "https://test-project.supabase.co/auth/v1";

const OWNER = "b0000000-0000-4000-8000-0000000000b1";
const RIDER_A = "b0000000-0000-4000-8000-0000000000a1";
const RIDER_B = "b0000000-0000-4000-8000-0000000000a2";
const NO_PROFILE = "b0000000-0000-4000-8000-0000000000a3";
const USERS = [OWNER, RIDER_A, RIDER_B, NO_PROFILE];

/** Approves, or declines while declineNext is set; counts every charge. */
class FakeGateway implements PaymentGateway {
  readonly name = "test";
  declineNext = false;
  charges: ChargeRequest[] = [];
  async charge(req: ChargeRequest): Promise<ChargeResult> {
    this.charges.push(req);
    if (this.declineNext) {
      this.declineNext = false;
      return { status: "failed", reason: "insufficient funds" };
    }
    return {
      status: "succeeded",
      providerRef: `fake_${req.idempotencyKey}`,
      cardLast4: "4242",
    };
  }
  async refund() {
    return { providerRef: "fake_refund" };
  }
}

describe.skipIf(!databaseUrl)("Seat booking with a real database", () => {
  let app: INestApplication;
  let db: pg.Client;
  let privateKey: CryptoKey;
  let signer: TicketSigner;
  const gateway = new FakeGateway();
  let routeId: string;
  let departureId: string;
  let soonId: string;
  let windhoek: string;
  let swakop: string;
  let day: string;
  let keyCount = 0;
  const key = () =>
    `00000000-0000-4000-8000-${String((keyCount += 1)).padStart(12, "0")}`;

  const token = (userId: string) =>
    new SignJWT({ role: "authenticated", phone: "264811111111" })
      .setProtectedHeader({ alg: "ES256", kid: "test-key" })
      .setIssuer(ISSUER)
      .setAudience("authenticated")
      .setSubject(userId)
      .setExpirationTime("10m")
      .sign(privateKey);

  const as = async (userId: string) => ({
    Authorization: `Bearer ${await token(userId)}`,
  });
  const api = () => request(app.getHttpServer());

  const hold = async (
    userId: string,
    seats: number[],
    idem = key(),
    departure = departureId,
  ) =>
    api()
      .post("/v1/holds")
      .set(await as(userId))
      .set("Idempotency-Key", idem)
      .send({ departureId: departure, seats });

  const bookingBody = (holdId: string, seats: number[]) => ({
    holdId,
    pickup: { type: "point" },
    dropoff: { type: "point" },
    bags: seats.length,
    parcels: 0,
    passengers: seats.map((seat, i) =>
      i === 0
        ? { seat, name: "Ndapewa", isRider: true }
        : {
            seat,
            name: `Guest ${seat}`,
            phone: "+264817654321",
            isRider: false,
          },
    ),
  });

  async function cleanUp() {
    const mine = `(select id from public.bookings where rider_id = any($1))`;
    await db.query(
      `delete from public.booking_events where booking_id in ${mine}`,
      [USERS],
    );
    await db.query(
      `delete from public.booking_passengers where booking_id in ${mine}`,
      [USERS],
    );
    await db.query(
      `delete from public.refunds where payment_id in (select id from public.payments where booking_id in ${mine})`,
      [USERS],
    );
    await db.query(`delete from public.payments where booking_id in ${mine}`, [
      USERS,
    ]);
    await db.query(`delete from public.seat_alerts where rider_id = any($1)`, [
      USERS,
    ]);
    await db.query(
      `update public.seats set state = 'free', booking_id = null, held_until = null where booking_id in ${mine}`,
      [USERS],
    );
    await db.query(`delete from public.bookings where rider_id = any($1)`, [
      USERS,
    ]);
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.SUPABASE_URL = "https://test-project.supabase.co";
    delete process.env.REDIS_URL;

    db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    await cleanUp();
    await db.query(`delete from public.departures where owner_id = $1`, [
      OWNER,
    ]);
    await db.query(`delete from public.vehicles where owner_id = $1`, [OWNER]);
    await db.query(`delete from public.owners where user_id = $1`, [OWNER]);
    await db.query("delete from public.riders where user_id = any($1)", [
      USERS,
    ]);
    await db.query("delete from public.users where id = any($1)", [USERS]);
    await db.query("delete from auth.users where id = any($1)", [USERS]);

    await db.query("insert into auth.users (id) select unnest($1::uuid[])", [
      USERS,
    ]);
    await db.query(
      `insert into public.users (id, phone, first_name, last_name) values
        ($1, '+264812223333', 'Petrus', 'Nghipandulwa'),
        ($2, '+264811234567', 'Ndapewa', 'Shilongo'),
        ($3, '+264819876543', 'Johanna', 'Amukwaya')`,
      [OWNER, RIDER_A, RIDER_B],
    );
    await db.query("insert into public.riders (user_id) values ($1), ($2)", [
      RIDER_A,
      RIDER_B,
    ]);
    await db.query(
      "insert into public.owners (user_id, approval_status) values ($1, 'approved')",
      [OWNER],
    );

    const townId = async (name: string) =>
      (await db.query("select id from public.towns where name = $1", [name]))
        .rows[0].id as string;
    windhoek = await townId("Windhoek");
    swakop = await townId("Swakopmund");
    const route = await db.query(
      `insert into public.routes (from_town_id, to_town_id, distance_m, duration_s)
       values ($1, $2, 356000, 15600)
       on conflict (from_town_id, to_town_id) do update set active = true
       returning id`,
      [windhoek, swakop],
    );
    routeId = route.rows[0].id;
    await db.query(
      `delete from public.route_points where route_id = $1 and name like 'Test %'`,
      [routeId],
    );
    const points = await db.query(
      `insert into public.route_points (route_id, kind, name, location, minutes_from_start, sort_order, wait_minutes)
       values
        ($1, 'pickup', 'Test Wernhil Park', extensions.st_point(17.08, -22.57, 4326)::extensions.geography, 0, 0, 0),
        ($1, 'stop', 'Test Karibib', extensions.st_point(15.85, -21.93, 4326)::extensions.geography, 120, 1, 15),
        ($1, 'dropoff', 'Test Swakopmund Spar', extensions.st_point(14.53, -22.68, 4326)::extensions.geography, 260, 2, 0)
       returning id, kind`,
      [routeId],
    );
    const point = (kind: string) =>
      points.rows.find((p) => p.kind === kind).id as string;
    const vehicle = await db.query(
      `insert into public.vehicles (owner_id, seat_layout_id, make, model, colour, year, plate, status)
       select $1, id, 'Toyota', 'Quantum', 'White', 2021, 'N 9001 T', 'approved'
       from public.seat_layouts where code = 'quantum_14'
       returning id`,
      [OWNER],
    );

    const insertDeparture = async (departsAt: string) => {
      const d = await db.query(
        `insert into public.departures (owner_id, route_id, vehicle_id, pickup_point_id, dropoff_point_id,
           departs_at, arrives_at, seat_price_cents, door_to_door, seat_count, seats_left)
         values ($1, $2, $3, $4, $5, ${departsAt}, ${departsAt} + interval '4 hours 20 minutes', 28000, true, 14, 14)
         returning id`,
        [OWNER, routeId, vehicle.rows[0].id, point("pickup"), point("dropoff")],
      );
      const id = d.rows[0].id as string;
      await db.query(
        `insert into public.seats (departure_id, seat_number) select $1, generate_series(1, 14)`,
        [id],
      );
      await db.query(
        `insert into public.departure_stops (departure_id, route_point_id, planned_at)
         values ($1, $2, ${departsAt} + interval '2 hours')`,
        [id, point("stop")],
      );
      return id;
    };
    departureId = await insertDeparture(
      `((current_date + 2)::timestamp + time '07:00') at time zone 'Africa/Windhoek'`,
    );
    soonId = await insertDeparture(`now() + interval '20 minutes'`);
    day = (
      await db.query(
        `select to_char((departs_at at time zone 'Africa/Windhoek')::date, 'YYYY-MM-DD') as day
         from public.departures where id = $1`,
        [departureId],
      )
    ).rows[0].day as string;

    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const jwk = {
      ...(await exportJWK(pair.publicKey)),
      kid: "test-key",
      alg: "ES256",
    };

    const { AppModule } = await import("../src/app.module.js");
    const { configureApp } = await import("../src/app.setup.js");
    const { JWT_VERIFIER, JwtVerifier } =
      await import("../src/auth/jwt-verifier.js");
    const { PAYMENT_GATEWAY } = await import("../src/booking/payments.js");
    const { TICKET_SIGNER } = await import("../src/booking/tickets.js");
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JWT_VERIFIER)
      .useValue(new JwtVerifier(createLocalJWKSet({ keys: [jwk] }), ISSUER))
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue(gateway)
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    signer = app.get(TICKET_SIGNER);
  });

  beforeEach(async () => {
    await cleanUp();
    gateway.charges = [];
    gateway.declineNext = false;
  });

  afterAll(async () => {
    await app?.close();
    if (!db) return;
    await cleanUp();
    await db.query(`delete from public.departures where owner_id = $1`, [
      OWNER,
    ]);
    await db.query(
      `delete from public.route_points where route_id = $1 and name like 'Test %'`,
      [routeId],
    );
    await db.query(`delete from public.vehicles where owner_id = $1`, [OWNER]);
    await db.query(`delete from public.owners where user_id = $1`, [OWNER]);
    await db.query("delete from public.riders where user_id = any($1)", [
      USERS,
    ]);
    await db.query("delete from public.users where id = any($1)", [USERS]);
    await db.query("delete from auth.users where id = any($1)", [USERS]);
    await db.end();
  });

  describe("search", () => {
    it("lists towns without signing in, with this week's trips from Windhoek", async () => {
      const response = await api().get("/v1/towns").expect(200);
      const town = response.body.find(
        (t: { name: string }) => t.name === "Swakopmund",
      );
      expect(town).toMatchObject({
        id: swakop,
        region: "Erongo",
        fromPriceCents: 28000,
      });
      expect(town.tripsThisWeek).toBeGreaterThanOrEqual(1);
    });

    it("gives the booking settings riders see, without LetsGo's commission", async () => {
      const response = await api().get("/v1/settings/booking").expect(200);
      expect(response.body).toEqual({
        depositRate: 0.25,
        holdMinutes: 10,
        doorToDoorCents: 5000,
        bagsIncludedPerSeat: 1,
        extraBagCents: 3000,
        parcelCents: 3000,
      });
    });

    it("finds the day's departures on sale, and counts the days around it", async () => {
      const response = await api()
        .get("/v1/departures")
        .query({ from: windhoek, to: swakop, date: day })
        .expect(200);
      expect(response.body.date).toBe(day);
      const mine = response.body.departures.find(
        (d: { id: string }) => d.id === departureId,
      );
      expect(mine).toMatchObject({
        id: departureId,
        from: { name: "Windhoek" },
        to: { name: "Swakopmund" },
        seatPriceCents: 28000,
        seatCount: 14,
        seatsLeft: 14,
        vehicle: {
          make: "Toyota",
          model: "Quantum",
          kind: "minibus",
          plate: "N 9001 T",
          seatLayout: "quantum_14",
        },
        driver: { name: "Petrus N.", initials: "PN" },
        pickupPoint: "Test Wernhil Park",
        dropoffPoint: "Test Swakopmund Spar",
        doorToDoor: true,
        delayMinutes: 0,
      });
      expect(
        response.body.nearby.map((n: { date: string }) => n.date),
      ).toHaveLength(5);
    });

    it("leaves out a departure past the sales cut-off", async () => {
      const response = await api()
        .get("/v1/departures")
        .query({
          from: windhoek,
          to: swakop,
          date: new Date().toISOString().slice(0, 10),
        })
        .expect(200);
      expect(
        response.body.departures.map((d: { id: string }) => d.id),
      ).not.toContain(soonId);
    });

    it("refuses a day that isn't YYYY-MM-DD", async () => {
      const response = await api()
        .get("/v1/departures")
        .query({ from: windhoek, to: swakop, date: "next friday" })
        .expect(400);
      expect(response.body.code).toBe("INVALID_INPUT");
    });

    it("shows one departure with its seat map, stops and taken seats", async () => {
      await db.query(
        "update public.seats set state = 'off_sale' where departure_id = $1 and seat_number = 1",
        [departureId],
      );
      const response = await api()
        .get(`/v1/departures/${departureId}`)
        .expect(200);
      await db.query(
        "update public.seats set state = 'free' where departure_id = $1 and seat_number = 1",
        [departureId],
      );
      expect(response.body.seatMap[0]).toEqual([1, 2, "A", "D"]);
      expect(response.body.stops).toEqual([
        { name: "Test Karibib", at: expect.any(String), waitMinutes: 15 },
      ]);
      expect(response.body.takenSeats).toEqual([1]);
      expect(response.body.seatsLeft).toBe(13);
      await api().get("/v1/departures/not-a-trip").expect(404);
    });
  });

  describe("holding seats", () => {
    it("needs a signed-in rider with a profile, and an Idempotency-Key", async () => {
      await api()
        .post("/v1/holds")
        .send({ departureId, seats: [6] })
        .expect(401);
      const noKey = await api()
        .post("/v1/holds")
        .set(await as(RIDER_A))
        .send({ departureId, seats: [6] })
        .expect(400);
      expect(noKey.body.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
      const noProfile = await hold(NO_PROFILE, [6]);
      expect(noProfile.status).toBe(403);
      expect(noProfile.body.code).toBe("PROFILE_NOT_FOUND");
    });

    it("holds seats for 10 minutes and shows them taken", async () => {
      const response = await hold(RIDER_A, [7, 6]);
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ departureId, seats: [6, 7] });
      const minutes =
        (Date.parse(response.body.heldUntil) - Date.now()) / 60_000;
      expect(minutes).toBeGreaterThan(9);
      expect(minutes).toBeLessThanOrEqual(10.1);
      const detail = await api()
        .get(`/v1/departures/${departureId}`)
        .expect(200);
      expect(detail.body.takenSeats).toEqual([6, 7]);
      expect(detail.body.seatsLeft).toBe(12);
    });

    it("gives the same hold for the same Idempotency-Key", async () => {
      const idem = key();
      const first = await hold(RIDER_A, [6], idem);
      const again = await hold(RIDER_A, [6], idem);
      expect(again.status).toBe(201);
      expect(again.body.id).toBe(first.body.id);
    });

    it("gives the seat to exactly one of two riders who go for it at the same moment", async () => {
      const [a, b] = await Promise.all([
        hold(RIDER_A, [9, 10]),
        hold(RIDER_B, [10, 11]),
      ]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual([201, 409]);
      const lost = a.status === 409 ? a : b;
      expect(lost.body).toEqual({
        code: "SEAT_TAKEN",
        message: "Seat 10 was just taken",
        seats: [10],
      });
      const { rows } = await db.query(
        "select count(*)::int as held from public.seats where departure_id = $1 and state = 'held'",
        [departureId],
      );
      expect(rows[0].held).toBe(2);
    });

    it("lets the last hold go when the rider picks again", async () => {
      await hold(RIDER_A, [3]);
      await hold(RIDER_A, [4]);
      const detail = await api()
        .get(`/v1/departures/${departureId}`)
        .expect(200);
      expect(detail.body.takenSeats).toEqual([4]);
    });

    it("frees a hold that ran out, for the next rider and in the sweep", async () => {
      const first = await hold(RIDER_A, [12]);
      await db.query(
        "update public.bookings set held_until = now() - interval '1 minute' where id = $1",
        [first.body.id],
      );
      await db.query(
        "update public.seats set held_until = now() - interval '1 minute' where booking_id = $1",
        [first.body.id],
      );
      expect((await hold(RIDER_B, [12])).status).toBe(201);

      const second = await hold(RIDER_A, [13]);
      await db.query(
        "update public.bookings set held_until = now() - interval '1 minute' where id = $1",
        [second.body.id],
      );
      const { HoldsService } = await import("../src/booking/holds.service.js");
      expect(await app.get(HoldsService).sweep()).toBeGreaterThanOrEqual(1);
      const { rows } = await db.query(
        "select state from public.seats where departure_id = $1 and seat_number = 13",
        [departureId],
      );
      expect(rows[0].state).toBe("free");
    });

    it("lets go of a hold on request, twice without complaint", async () => {
      const held = await hold(RIDER_A, [5]);
      await api()
        .delete(`/v1/holds/${held.body.id}`)
        .set(await as(RIDER_A))
        .expect(204);
      await api()
        .delete(`/v1/holds/${held.body.id}`)
        .set(await as(RIDER_A))
        .expect(204);
      expect((await hold(RIDER_B, [5])).status).toBe(201);
    });

    it("refuses seats once sales have closed", async () => {
      const response = await hold(RIDER_A, [1], key(), soonId);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("SALES_CLOSED");
    });
  });

  describe("booking", () => {
    it("prices on the server, charges the deposit once, and signs the ticket", async () => {
      const held = await hold(RIDER_A, [6, 7]);
      const idem = key();
      const response = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", idem)
        .send(bookingBody(held.body.id, [6, 7]));
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        id: held.body.id,
        status: "booked",
        reference: expect.stringMatching(/^LG-[0-9A-Z]{4}$/),
        seats: [6, 7],
        bags: 2,
        cardLast4: "4242",
        driverPhone: "+264812223333",
        price: {
          fareCents: 56000,
          depositCents: 14000,
          balanceCents: 42000,
          totalCents: 56000,
          extraBags: 0,
        },
      });
      expect(response.body.passengers).toEqual([
        { seat: 6, name: "Ndapewa", isRider: true },
        { seat: 7, name: "Guest 7", phone: "+264817654321", isRider: false },
      ]);
      expect(signer.check(response.body.ticketCode)).toBe(true);
      expect(response.body.ticketCode).toContain(
        `|${response.body.reference}|6,7|${departureId}|`,
      );

      // Commission is kept on the booking, not shown to the rider.
      const { rows } = await db.query(
        "select commission_cents from public.bookings where id = $1",
        [held.body.id],
      );
      expect(rows[0].commission_cents).toBe(5600);

      const again = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", idem)
        .send(bookingBody(held.body.id, [6, 7]));
      expect(again.status).toBe(201);
      expect(again.body.id).toBe(held.body.id);
      expect(gateway.charges).toHaveLength(1);

      const detail = await api()
        .get(`/v1/departures/${departureId}`)
        .expect(200);
      expect(detail.body.takenSeats).toEqual([6, 7]);
    });

    it("adds door to door and extra bags to the balance", async () => {
      const held = await hold(RIDER_A, [2]);
      const response = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send({
          ...bookingBody(held.body.id, [2]),
          pickup: {
            type: "door",
            address: "12 Nelson Mandela Avenue, Klein Windhoek",
          },
          bags: 3,
          parcels: 1,
          largeItems: "A bicycle",
        })
        .expect(201);
      expect(response.body.price).toEqual({
        fareCents: 28000,
        doorFeeCents: 5000,
        extraFeeCents: 9000,
        totalCents: 42000,
        depositCents: 7000,
        balanceCents: 35000,
        extraBags: 2,
      });
      expect(response.body.pickup).toEqual({
        type: "door",
        address: "12 Nelson Mandela Avenue, Klein Windhoek",
      });
      expect(response.body.largeItems).toBe("A bicycle");
    });

    it("needs one passenger per held seat, with numbers for the others", async () => {
      const held = await hold(RIDER_A, [6, 7]);
      const wrong = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [6]))
        .expect(400);
      expect(wrong.body.code).toBe("PASSENGERS_DONT_MATCH");
      const body = bookingBody(held.body.id, [6, 7]);
      delete (body.passengers[1] as { phone?: string }).phone;
      const noPhone = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(body)
        .expect(400);
      expect(noPhone.body.code).toBe("PHONE_REQUIRED");
      expect(gateway.charges).toHaveLength(0);
    });

    it("keeps the hold when the card is declined", async () => {
      const held = await hold(RIDER_A, [8]);
      gateway.declineNext = true;
      const response = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [8]))
        .expect(402);
      expect(response.body.code).toBe("PAYMENT_DECLINED");
      const { rows } = await db.query(
        "select status from public.bookings where id = $1",
        [held.body.id],
      );
      expect(rows[0].status).toBe("held");
      await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [8]))
        .expect(201);
    });

    it("says the seats went when the hold was let go first", async () => {
      const held = await hold(RIDER_A, [11]);
      await api()
        .delete(`/v1/holds/${held.body.id}`)
        .set(await as(RIDER_A))
        .expect(204);
      const response = await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [11]))
        .expect(409);
      expect(response.body.code).toBe("HOLD_EXPIRED");
    });

    it("shows riders only their own bookings", async () => {
      const held = await hold(RIDER_A, [3]);
      await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [3]))
        .expect(201);
      await hold(RIDER_A, [4]); // a hold is not a booking
      const list = await api()
        .get("/v1/bookings")
        .set(await as(RIDER_A))
        .expect(200);
      expect(list.body.map((b: { id: string }) => b.id)).toEqual([
        held.body.id,
      ]);
      await api()
        .get(`/v1/bookings/${held.body.id}`)
        .set(await as(RIDER_A))
        .expect(200);
      await api()
        .get(`/v1/bookings/${held.body.id}`)
        .set(await as(RIDER_B))
        .expect(404);
      expect(
        (
          await api()
            .get("/v1/bookings")
            .set(await as(RIDER_B))
            .expect(200)
        ).body,
      ).toEqual([]);
    });

    it("cancels before the trip leaves: deposit kept, seats back on sale, no driver number", async () => {
      const held = await hold(RIDER_A, [6, 7]);
      await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [6, 7]))
        .expect(201);
      const cancelled = await api()
        .post(`/v1/bookings/${held.body.id}/cancel`)
        .set(await as(RIDER_A))
        .expect(200);
      expect(cancelled.body.status).toBe("cancelled");
      expect(cancelled.body.driverPhone).toBeUndefined();
      expect(cancelled.body.price.depositCents).toBe(14000);
      await api()
        .post(`/v1/bookings/${held.body.id}/cancel`)
        .set(await as(RIDER_A))
        .expect(200);
      expect((await hold(RIDER_B, [6, 7])).status).toBe(201);
    });

    it("refuses to cancel once the trip has left", async () => {
      const held = await hold(RIDER_A, [14]);
      await api()
        .post("/v1/bookings")
        .set(await as(RIDER_A))
        .set("Idempotency-Key", key())
        .send(bookingBody(held.body.id, [14]))
        .expect(201);
      await db.query(
        "update public.departures set status = 'on_the_road' where id = $1",
        [departureId],
      );
      const response = await api()
        .post(`/v1/bookings/${held.body.id}/cancel`)
        .set(await as(RIDER_A));
      await db.query(
        "update public.departures set status = 'scheduled' where id = $1",
        [departureId],
      );
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("TOO_LATE");
    });

    it("saves a seat alert once", async () => {
      for (let i = 0; i < 2; i += 1) {
        await api()
          .post("/v1/seat-alerts")
          .set(await as(RIDER_A))
          .send({ departureId })
          .expect(204);
      }
      const { rows } = await db.query(
        "select count(*)::int as n from public.seat_alerts where rider_id = $1",
        [RIDER_A],
      );
      expect(rows[0].n).toBe(1);
    });
  });
});
