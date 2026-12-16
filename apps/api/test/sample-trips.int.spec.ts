// The staging seed adds sample trips that can be taken out again without touching real
// data. Runs in CI, and locally when TEST_DATABASE_URL is set.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;
const seed = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../supabase/seed/${name}`, import.meta.url)),
    "utf8",
  );

describe.skipIf(!databaseUrl)("Sample trips seed", () => {
  let db: pg.Client;
  const count = async (query: string) =>
    Number((await db.query(query)).rows[0].n);
  const sampleDepartures = `select count(*) as n from public.departures where owner_id::text like '5a3e0000-%'`;

  beforeAll(async () => {
    db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    await db.query(seed("remove-sample-trips.sql"));
  });

  afterAll(async () => {
    await db?.query(seed("remove-sample-trips.sql"));
    await db?.end();
  });

  it("adds two weeks of trips, and running it again adds nothing more", async () => {
    const towns = await count("select count(*) as n from public.towns");
    await db.query(seed("sample-trips.sql"));
    const first = await count(sampleDepartures);
    expect(first).toBeGreaterThan(200);
    await db.query(seed("sample-trips.sql"));
    expect(await count(sampleDepartures)).toBe(first);
    expect(await count("select count(*) as n from public.towns")).toBe(towns);

    // The 07:00 to Swakopmund from the designs: 6 of 14 seats left.
    const { rows } = await db.query(
      `select d.seats_left from public.departures d join public.vehicles v on v.id = d.vehicle_id
       where v.plate = 'N 4567 W' and (d.departs_at at time zone 'Africa/Windhoek')::time = '07:00'
       limit 1`,
    );
    expect(rows[0].seats_left).toBe(6);
  });

  it("takes out every sample row, with bookings riders made on them", async () => {
    await db.query(seed("sample-trips.sql"));
    const rider = "5a3e0000-0000-4000-8000-0000000000ff";
    await db.query(
      "insert into auth.users (id) values ($1) on conflict do nothing",
      [rider],
    );
    await db.query(
      "insert into public.users (id, phone, first_name) values ($1, '+264810000099', 'Tester') on conflict do nothing",
      [rider],
    );
    await db.query(
      "insert into public.riders (user_id) values ($1) on conflict do nothing",
      [rider],
    );
    await db.query(
      `insert into public.bookings (reference, rider_id, departure_id, status, held_until, bags, parcels,
         seat_count, fare_cents, deposit_rate, commission_rate, deposit_cents, commission_cents, balance_cents,
         idempotency_key)
       select 'LG-SMPL', $1, id, 'held', now() + interval '10 minutes', 0, 0, 1, 28000, 0.25, 0.1, 7000, 2800,
         21000, 'sample-test'
       from public.departures where owner_id::text like '5a3e0000-%' limit 1`,
      [rider],
    );

    await db.query(seed("remove-sample-trips.sql"));
    expect(await count(sampleDepartures)).toBe(0);
    for (const table of ["routes", "route_points", "vehicles"]) {
      expect(
        await count(
          `select count(*) as n from public.${table} where id::text like '5a3e0000-%'`,
        ),
      ).toBe(0);
    }
    expect(
      await count(
        "select count(*) as n from public.users where id::text like '5a3e0000-%'",
      ),
    ).toBe(0);
    expect(
      await count(
        "select count(*) as n from public.bookings where reference = 'LG-SMPL'",
      ),
    ).toBe(0);
  });
});
