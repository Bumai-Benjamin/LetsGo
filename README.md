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
    api/          Backend and workers
  packages/
    types/        Shared TypeScript types
    api-client/   Typed client used by the apps and dashboard
    ui/           Shared app components and the Espresso & Copper theme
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

| Command                  | What it does                                  |
| ------------------------ | --------------------------------------------- |
| `pnpm check`             | Lint, typecheck, test and build every package |
| `pnpm lint`              | Lint every package                            |
| `pnpm test`              | Run every package's tests                     |
| `pnpm format`            | Format the code with Prettier                 |
| `pnpm validate:openapi`  | Validate `docs/api/letsgo-openapi.yaml`       |
| `pnpm validate:asyncapi` | Validate `docs/api/letsgo-asyncapi.yaml`      |

`pnpm validate:openapi` needs Python with `pip install openapi-spec-validator pyyaml`.

## Project management

Work is tracked in Jira (project key `LG`) in two-week sprints. Put the issue key in branch names, commit messages and pull request titles, such as `LG-28 Set pickup and drop-off`, so the work shows up on the Jira issue.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, pull request and review rules.
