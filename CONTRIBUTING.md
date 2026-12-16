# Contributing to LetsGo

These are the working rules for the LetsGo repository. They keep `main` releasable at all times and link every change to its Jira issue.

## Branches

- `main` is protected. Nobody pushes to it directly; every change arrives through a pull request.
- Create one branch per Jira issue, named after its key: `LG-28-pickup-and-dropoff`.
- Keep branches short-lived. Merge within a few days, and rebase on `main` if it falls behind.

## Commits

- Start every commit message with the Jira key: `LG-28 Add pin drop for pickup`.
- Keep each commit focused on one change.
- Never commit secrets, API keys or `.env` files. Use `.env.example` to show which variables are needed.

## Pull requests

1. Open the pull request against `main`. The template lists what to fill in.
2. Start the title with the Jira key: `LG-28 Set pickup and drop-off`. CI fails if the key is missing.
3. Wait for every CI check to pass:
   - **Lint, typecheck, test and build**
   - **Validate API specs**
   - **PR title has Jira key**
4. Merge with **Squash and merge**. The branch is deleted automatically afterwards.

## Definition of done

A Jira issue moves to Done only when:

- it meets the acceptance criteria in the issue and the SRS requirement
- it has been tested on a real Android phone, and on an iPhone if iOS is affected
- business logic such as fares, matching and trip stages has automated tests
- CI passes and the pull request is merged into `main`
- the API spec in `docs/api` is updated if an endpoint or live event changed

## Jira workflow

Issues move across the board: **Backlog → Ready → In progress → Testing → Done**. Each sprint lasts two weeks and ends with a short demo of what works on a phone.

## Repository settings

The rules for `main` live in `.github/rulesets/protect-main.json`. To apply them, open **Settings → Rules → Rulesets → New ruleset → Import a ruleset**, pick that file and click **Create**. The ruleset:

- requires a pull request to change `main` (no approvals needed while the team is one person)
- requires the three CI checks above to pass
- allows squash merge only
- blocks force pushes and deleting `main`, with no one allowed to bypass, including admins

Under **Settings → General → Pull Requests**, also untick **Allow merge commits** and **Allow rebase merging**, and tick **Automatically delete head branches**.

On a free GitHub account, rulesets only take effect on public repositories. A private repository needs GitHub Pro or a paid organization plan.

## Database changes

The database schema lives in `supabase/migrations` as SQL files, and those files are the only way to change it. Add a new migration for every change, never edit an applied one, and update `apps/api/src/database/schema.ts` in the same pull request. CI applies all migrations to an empty database and fails if `schema.ts` no longer matches. `supabase/README.md` has the steps.

## API specs

`docs/api/letsgo-openapi.yaml` (REST) and `docs/api/letsgo-asyncapi.yaml` (live Socket.IO events) are the contract between the apps and the backend. Change them in the same pull request as the code, and CI validates both.
