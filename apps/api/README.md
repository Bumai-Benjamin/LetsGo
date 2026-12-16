# LetsGo API

The backend for the rider app, driver app and admin dashboard: NestJS 12 on Node.js, with the Supabase PostgreSQL database, Redis for live state, and Socket.IO for live events (added with live tracking). The contract is in `docs/api`.

## What is here

| Path                | What it does                                                                   |
| ------------------- | ------------------------------------------------------------------------------ |
| `src/config/env.ts` | Checks the environment variables at startup                                    |
| `src/database/`     | Database connection (Drizzle ORM), table definitions and PostGIS map types     |
| `src/auth/`         | Checks the Supabase login token on every request unless a route is `@Public()` |
| `src/redis/`        | Redis connection, optional until live tracking is built                        |
| `src/health/`       | `GET /v1/health`: database and Redis status, no login needed                   |
| `src/account/`      | `GET /v1/me`: the logged-in user's profile                                     |
| `src/booking/`      | Seat booking: towns, departure search, seat holds, bookings, deposits, tickets |
| `src/common/`       | Turns every error into the spec's `{ code, message }` format                   |

## How login works

The apps log in with Supabase (SMS code for riders and drivers, email and two-factor for staff) and send the access token to the API as `Authorization: Bearer <token>`. The API checks the token's signature against the public keys Supabase publishes, so no secret is shared with the API.

## How seat booking works

1. **Search** (no login): `GET /v1/towns`, `GET /v1/settings/booking`, `GET /v1/departures?from&to&date` (a day in Windhoek time) and `GET /v1/departures/{id}` with its stops and live seat map.
2. **Hold** (`POST /v1/holds`): in one transaction the chosen seats are locked, checked and held for the hold time (10 minutes) as a booking in `held`. Seats are locked in seat order, so two riders after the same seat queue and exactly one gets it; the other gets `409 SEAT_TAKEN` naming the seats. A rider has one hold at a time. Holds that run out are released when someone next tries those seats, and by a sweep every minute.
3. **Book** (`POST /v1/bookings`): the server prices the booking from the settings (`src/booking/pricing.ts`) and copies the rates onto it. It opens a payment for the deposit, charges it outside the transaction, then marks the booking and seats `booked` and signs the QR ticket (`src/booking/tickets.ts`). A payment that comes back after the hold was lost is refunded.
4. **After**: `GET /v1/bookings`, `GET /v1/bookings/{id}` and `POST /v1/bookings/{id}/cancel` (until the trip leaves; the deposit is kept). `POST /v1/seat-alerts` saves "tell me when a seat opens".

Holds and bookings need an `Idempotency-Key` header (a UUID per action): a retry returns the same hold or booking and never charges twice. Every status change is logged in `booking_events`.

**Payments:** `PAYMENT_PROVIDER=test` is the only provider until one is chosen. It approves every deposit and moves no money. A real provider implements `PaymentGateway` in `src/booking/payments.ts`; the app will then add the provider's card step, and the provider's confirmation will call the same "record the outcome" step as today.

**Tickets:** set `TICKET_SIGNING_KEY` (an Ed25519 key, `openssl genpkey -algorithm ed25519`) on staging and production. Without it a key is made at each start and older tickets stop checking out.

## Running it locally

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` from the Supabase dashboard (Project Settings > Database > Connection string > Session pooler).
2. From the repo root: `pnpm install`
3. From `apps/api`: `pnpm dev`, then open http://localhost:3000/v1/health

## Tests

`pnpm test` runs the unit tests. With `TEST_DATABASE_URL` pointing at a database that has the migrations applied (see `supabase/README.md`), it also runs the database tests: the API end to end, and a check that `src/database/schema.ts` matches the real tables. CI always runs both.
