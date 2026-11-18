# Supabase

LetsGo uses Supabase for three things only: the PostgreSQL database (with PostGIS), phone and staff login, and file storage. Everything else, including every endpoint the apps call, runs in the NestJS API in `apps/api`.

| Project          | Ref                    | Region                           |
| ---------------- | ---------------------- | -------------------------------- |
| `letsgo-staging` | `uzuenxiysilffubogrwt` | Frankfurt (`eu-central-1`)       |
| Production       | Not created yet        | Frankfurt, created before launch |

The NestJS server and Redis must run in the same region as the database, or every query crosses continents.

## Migrations

`migrations/` holds the database schema as plain SQL, applied in filename order. They are the single source of truth for the database.

- `..._launch_schema.sql`: the 23 launch tables, enums, indexes and triggers
- `..._lock_down_and_storage.sql`: row level security on every table with no policies, and no table access for Supabase's `anon` and `authenticated` roles. Only the API reaches the tables. It also creates the private `driver-documents` and `profile-photos` buckets.
- `..._default_settings.sql`: starting values for the matching settings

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
