---
okf:
  type: reference
description: What VTM sends to the log endpoint, Sentry and Google Tag Manager, and when.
---

# Observability

## Logs

`LogsProvider.dispatchLog` adds an entry to the `logs` slice. Every 60 seconds `src/app/store/logs/logs.effects.ts` sends the waiting entries to `/log` and clears them if that succeeds.

- Up to 500 entries are kept. The oldest are dropped first.
- Entries are copied to local storage, so they survive a reload.
- Setting `isAutomation` to `true` in local storage turns sending off, for automated test runs.

`ResponseLoggerInterceptor` logs each successful response, each failure, and any request over 10 seconds.

## Sentry

`AppComponent` starts Sentry, with the package version as the release.

| Setting | Value |
| --- | --- |
| Session replay | 10% of sessions, and every session with an error |
| Performance traces | 2.5% |
| User | Entra object ID only |

Production deployments upload source maps to Sentry, then remove them from the published files.

## Analytics

Google Tag Manager receives a page event on each navigation, along with the user's role, the app version and a user ID. `AnalyticsService` hashes that ID with SHA-256. In production it hashes the employee ID, or the object ID if there is none. Elsewhere it hashes the email address.

Do not send names, email addresses, VINs or VRMs to analytics.
