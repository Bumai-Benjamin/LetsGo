# Apps

Each folder here is one deployable part of LetsGo:

- `rider/`: rider app for Android and iOS (React Native with Expo)
- `driver/`: driver app for Android and iOS (React Native with Expo)
- `admin/`: admin dashboard for staff (React web app)
- `api/`: backend and workers (NestJS, using the Supabase database in `supabase/`)

Every app has its own `package.json` with `lint`, `typecheck`, `test` and `build` scripts, so `pnpm check` at the repo root covers it automatically.
