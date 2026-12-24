---
okf:
  type: overview
description: How VTM starts, how a screen gets its data, and which parts are still being modernised.
---

# Architecture

VTM is a single-page Angular app. It has no server of its own: the built files are static, and all data comes from the CVS backend.

## How a screen gets its data

```mermaid
flowchart TD
    Route["Route<br/>guards and resolvers"] --> Feature["Feature component"]
    Feature -- "dispatch action" --> Effect["NgRx effect"]
    Effect --> Http["HttpService"]
    Http --> API["CVS backend"]
    API --> Effect
    Effect -- "success or failure" --> Store["NgRx store"]
    Store -- "selectSignal" --> Feature
```

- **Guards** check sign-in, role or feature flag before a route opens.
- **Resolvers** load what the screen needs, such as the technical record and its test results.
- **Feature components** read the store and call services. **Shared components** in `src/app/components` only use inputs and outputs.
- **Effects** are the main callers of `HttpService`.

## Start-up

`src/main.ts` bootstraps `AppComponent` with these main pieces:

| Piece | Purpose |
| --- | --- |
| `AppRoutingModule` | Top-level lazy routes |
| `MsalModule` | Microsoft sign-in |
| `AppStoreModule` | Registers every NgRx slice |
| `InterceptorModule` | Retry and error handling for HTTP |
| `GoogleTagManagerModule` | Analytics |
| `CustomRouteReuseStrategy` | Reuses a component only when both the route and its params are the same |
| `provideHttpCache` | In-memory HTTP cache (cashew) |
| App initialiser | Dispatches `fetchFeatureFlags` |

`AppComponent` then starts Sentry, begins the log upload timer and renders the shell: header, phase banner, breadcrumbs, global error and warning, spinner, router outlet and footer.

## Routing

The top-level routes are in `src/app/app-routing.module.ts`. Path segments come from the enums in `src/app/models/routes.enum.ts`.

| Path | Feature folder |
| --- | --- |
| `/` | `features/home` |
| `/search` | `features/search` |
| `/create` | `features/tech-record/create` |
| `/batch` | `features/tech-record/batch` |
| `/tech-records/:systemNumber/:createdTimestamp` | `features/tech-record` |
| `/test-records/:systemNumber/test-result/:testResultId/:testNumber` | `features/test-records/amend` |
| `/reference-data` | `features/reference-data` |
| `/betas` | `features/betas` |

Leaving an edit screen clears the draft. `CancelEditTechGuard`, `CancelEditTestGuard` and `cancelBatchGuard` do this, so an unsaved change does not leak into the next record.

## Old and new side by side

The app is being modernised in place, so two styles exist for several things:

| Area | Older | Newer |
| --- | --- | --- |
| Test result forms | `FormNode` templates | Signal forms, chosen per test type. See [Forms](/technical/forms). |
| Configuration | NgModules through `importProvidersFrom` | `provide*()` functions |
| Actions and reducers | `createAction`, `createReducer` | `createActionGroup`, `createFeature` |
| Services | `@Injectable({ providedIn: 'root' })` | `@Service()` |

`AGENTS.md` says which to use in new code. For the size of the first download and how to keep it small, see [ADR 0006](/adr/0006-bundle-size).
