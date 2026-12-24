---
okf:
  type: reference
description: Every config key, how local and deployed builds get their values, and how to add one.
---

# Configuration

Code reads config from `environment` (`@environments/environment`). Values are fixed when the app is built.

## Where values come from

| Build | Source |
| --- | --- |
| Local | `setenv.ts` reads `.env` and writes `src/environments/environment.deploy.ts`, which git ignores |
| Deployed | The CD workflow fetches `environment.deploy.ts` from AWS Secrets Manager |
| `production` Angular configuration | `environment.prod.ts`. CI uses this to check that the app builds. |

## Keys

| Key | Purpose |
| --- | --- |
| `production` | Production behaviour, such as how analytics IDs are made |
| `TARGET_ENV` | Environment name |
| `VTM_CLIENT_ID`, `VTM_AUTHORITY_ID`, `VTM_REDIRECT_URI` | Microsoft sign-in |
| `VTM_API_URI`, `VTM_API_CLIENT_ID` | Backend address and the scope to ask for |
| `RemoveAADFullAccessRole` | Ignore `CVSFullAccess`, for testing |
| `EnableDevTools` | Turn on the NgRx devtools |
| `LOGS_API_KEY` | Key for `/log` |
| `DOCUMENT_RETRIEVAL_API_KEY` | Key for document retrieval |
| `FEEDBACK_URI` | Feedback link in the phase banner |
| `SENTRY_DSN` | Sentry project |
| `VTM_GTM_CONTAINER_ID`, `VTM_GTM_MEASUREMENT_ID` | Google Tag Manager |

`.env.example` lists only the keys needed to sign in and call the backend. Without the others, document downloads, logs and analytics will not work locally.

Because this is a browser app, everything here can be read by anyone who can load it. Do not treat any value as secret from users.

## Adding a key

1. Add it to `setenv.ts`, `.env.example`, `environment.ts` and `environment.prod.ts`.
2. Have the value added to each environment's secret before you merge. A push to `develop` deploys straight away.
3. Add it to the table above.
