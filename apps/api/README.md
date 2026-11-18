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
| `src/common/`       | Turns every error into the spec's `{ code, message }` format                   |

## How login works

The apps log in with Supabase (SMS code for riders and drivers, email and two-factor for staff) and send the access token to the API as `Authorization: Bearer <token>`. The API checks the token's signature against the public keys Supabase publishes, so no secret is shared with the API.

## Running it locally

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` from the Supabase dashboard (Project Settings > Database > Connection string > Session pooler).
2. From the repo root: `pnpm install`
3. From `apps/api`: `pnpm dev`, then open http://localhost:3000/v1/health

## Tests

`pnpm test` runs the unit tests. With `TEST_DATABASE_URL` pointing at a database that has the migrations applied (see `supabase/README.md`), it also runs the database tests: the API end to end, and a check that `src/database/schema.ts` matches the real tables. CI always runs both.
