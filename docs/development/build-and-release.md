---
okf:
  type: guide
description: What the git hooks and CI check, how each environment is deployed, and how to use the dev environments.
---

# Build and release

## Commit hooks

| Hook | Runs |
| --- | --- |
| `pre-commit` | lint-staged, a docs build if `docs/` changed, then security checks (git-secrets and scanrepo) |
| `commit-msg` | commitlint. Use Conventional Commits with the Jira ticket as the scope. |

If a security check fails, fix the cause. Do not skip the hook.

## CI

`.github/workflows/ci.yml` runs on pull requests to `develop` and `release/**`:

1. a Snyk security scan
2. lint
3. format check
4. an npm audit, which reports but does not block
5. unit tests with coverage
6. a docs build, with a check that the committed `llms` files are current
7. a production build

## Deployment

`.github/workflows/cd.yml` deploys VTM.

```mermaid
flowchart TD
    A["Merge to develop"] --> B["Deploy to develop<br/>automatically"]
    M["Run the CD workflow<br/>by hand"] --> C["integration, preprod,<br/>prod or a dev environment"]
```

Each run:

1. fetches the environment's config from AWS Secrets Manager
2. builds with the `deploy` configuration
3. uploads source maps to Sentry, for production only
4. removes source maps from the files
5. copies the files to S3

Outside preprod and prod, the build also includes a `version.json` file that describes what was deployed.

## Dev environments

`vtmdev-1` and `vtmdev-2` are for trying a branch before it merges. Two inputs work only for these:

| Input | Use |
| --- | --- |
| `branch` | Deploy a branch other than the one the workflow runs from |
| `backend` | Point the app at a different backend, such as one for a ticket |

`run-automation` runs the Playwright suite against the finished deployment. It is not allowed for preprod or prod.

::: callout info "To confirm"
Approvals and timings for a production release are agreed outside this repo and are not described here.
:::
