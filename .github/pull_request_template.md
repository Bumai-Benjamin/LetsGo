<!--
PR title must start with the Jira key, for example: LG-28 Set pickup and drop-off
CI checks the title, and the key links this PR to the Jira issue.
-->

## What and why

Jira: LG-

<!-- What this PR changes and why. Mention the SRS requirement ID if there is one, e.g. FR-R-03. -->

## How to test

1.
2.

## Screenshots

<!-- For changes to the rider app, driver app or admin dashboard. Delete this section otherwise. -->

| Android | iOS |
| ------- | --- |
|         |     |

## Definition of done

- [ ] PR title starts with the Jira key (LG-123)
- [ ] Meets the acceptance criteria in the Jira issue and the SRS requirement
- [ ] Tested on a real Android phone, and on an iPhone if iOS is affected
- [ ] Tests added or updated for business logic (fares, matching, trip stages)
- [ ] Lint, typecheck, tests and build pass in CI
- [ ] API spec in `docs/api` updated if an endpoint or live event changed
- [ ] No secrets, API keys or real personal data in the code, commits or screenshots
