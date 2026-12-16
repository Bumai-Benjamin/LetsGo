# LetsGo

LetsGo is a ride-hailing platform for Windhoek, made of a rider app and a driver app for Android and iOS, a web admin dashboard for staff, and the backend that connects them.

The first version launches with instant rides, fixed fares, live driver tracking, cash payments and SOS. Scheduled rides, contract accounts, card payments and trip sharing follow in the first update after launch.

## Repository layout

```text
LetsGo/
  apps/
    rider/        Rider app (React Native with Expo)
    driver/       Driver app (React Native with Expo)
    admin/        Admin dashboard (React web app)
    api/          Backend and workers (NestJS)
  supabase/
    migrations/   Database schema as SQL (PostgreSQL + PostGIS on Supabase)
  packages/
    types/        Shared TypeScript types
    api-client/   Typed client used by the apps and dashboard
    ui/           Shared app components and the Solar Yellow & Slate Blue theme (light and dark)
  docs/
    api/          REST API (OpenAPI 3.1) and live events (AsyncAPI 3.0)
  scripts/        Repository tooling, such as spec validation
```

The `apps` and `packages` folders are filled in as each part is built.

## Getting started

You need Node.js 24 (see `.nvmrc`) and pnpm 12.

```bash
nvm use
corepack enable
pnpm install
```

## Common commands

| Command                  | What it does                                     |
| ------------------------ | ------------------------------------------------ |
| `pnpm check`             | Lint, typecheck, test and build every package    |
| `pnpm lint`              | Lint every package                               |
| `pnpm test`              | Run every package's tests                        |
| `pnpm format`            | Format the code with Prettier                    |
| `pnpm validate:openapi`  | Validate `docs/api/letsgo-openapi.yaml`          |
| `pnpm validate:asyncapi` | Validate `docs/api/letsgo-asyncapi.yaml`         |
| `pnpm test:migrations`   | Apply the database migrations to a test database |

`pnpm validate:openapi` needs Python with `pip install openapi-spec-validator pyyaml`. `pnpm test:migrations` needs PostgreSQL with PostGIS; see [supabase/README.md](supabase/README.md).

## Architecture

- **Supabase** holds the PostgreSQL + PostGIS database, handles login (SMS codes for riders and drivers, email with two-factor for staff) and stores files.
- **The NestJS API** in `apps/api` is the only way the apps reach data. It runs fares, matching, trip stages, SOS and subscriptions, and will carry live events over Socket.IO.
- **Redis** (managed) will hold live driver positions, offer locks and timers.
- **A hosted map service** provides routing and address search.

The API, Redis and database all run in the same region (Frankfurt).

## Project management

Work is tracked in Jira (project key `LG`) in two-week sprints. Put the issue key in branch names, commit messages and pull request titles, such as `LG-28 Set pickup and drop-off`, so the work shows up on the Jira issue.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, pull request and review rules.
