# Supabase

LetsGo uses Supabase for three things only: the PostgreSQL database (with PostGIS), phone and staff login, and file storage. Everything else, including every endpoint the apps call, runs in the NestJS API in `apps/api`.

| Project          | Ref                    | Region                           |
| ---------------- | ---------------------- | -------------------------------- |
| `letsgo-staging` | `uzuenxiysilffubogrwt` | Frankfurt (`eu-central-1`)       |
| Production       | Not created yet        | Frankfurt, created before launch |

The NestJS server and Redis must run in the same region as the database, or every query crosses continents.

## Migrations

`migrations/` holds the database schema as plain SQL, applied in filename order. They are the single source of truth for the database.

- `20261118..._launch_schema.sql`, `..._lock_down_and_storage.sql`, `..._default_settings.sql`: the first schema, built for in-town rides. Kept because migrations are never edited once applied.
- `20261208120715_intercity_schema.sql`: replaces the in-town tables with the intercity seat-booking schema from the Database Design doc (8 Dec 2026). Users, staff, riders, devices, saved places, landmarks, the action log and settings carry over. Every table has row level security on with no policies, the `anon` and `authenticated` roles have no access, and the private `documents` bucket holds owner, driver and vehicle papers. The old `driver-documents` bucket is unused and can be deleted in the dashboard.
- `20261208120858_intercity_settings_and_reference_data.sql`: starting settings (25% deposit, 10% commission, 10-minute seat hold, sales close 30 minutes before, N$ 50 door to door, N$ 30 per extra bag or parcel, Monday payouts), the 4-seat sedan and 14-seat minibus seat layouts, and 15 towns. The deposit, commission and payout day are working figures until management confirms them.

The apps never query tables directly. They log in and upload files with Supabase, and do everything else through the API.

## Changing the database

1. Add a new file to `migrations/` named `YYYYMMDDHHMMSS_short_description.sql`. Never edit a migration that has already been applied.
2. Update the matching table in `apps/api/src/database/schema.ts`.
3. Run the checks locally (needs PostgreSQL 16+ with PostGIS):

   ```sh
   createdb letsgo_test
   DATABASE_URL=postgres://postgres:postgres@localhost:5432/letsgo_test pnpm test:migrations
   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/letsgo_test pnpm test
   ```

4. Open a pull request. CI applies every migration to an empty PostgreSQL 17 + PostGIS database, then checks that `schema.ts` still matches it table by table.
5. After merging, apply the new migration to staging with `supabase db push`, or ask Claude to apply it with the Supabase connector.

`tests/supabase-stubs.sql` creates minimal stand-ins for Supabase's `auth` and `storage` schemas so the migrations can run on plain PostgreSQL. It is for tests only.

## Still to set up in the Supabase dashboard

- **Phone login:** Authentication > Sign In / Providers > Phone, once the SMS provider is chosen (LG-18). A Namibian provider can be connected through the Send SMS hook.
- **Staff login:** email sign-in with two-factor authentication (TOTP) for staff accounts.
