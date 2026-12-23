---
okf:
  type: reference
description: The feature flags in VTM, where they come from, and how to add or retire one.
---

# Feature flags

Flags let unfinished work ship without being visible. VTM fetches them from `/feature-flags/VTM` and keeps them in the `feature-flags` slice. [ADR 0005](/adr/0005-remote-feature-flags) explains why they are remote.

## Current flags

Defined in `src/app/services/feature-toggle-service/feature-toggle-service.ts`.

| Flag | Controls |
| --- | --- |
| `betas` | The betas page and its links |
| `testresultcreate` | The signal form screens for creating and amending tests. See [Forms](/technical/forms#choosing-old-or-new-test-screens). |
| `testresultamend` | Declared, but nothing in the code reads it |
| `adas-images-on-defects` | Viewing ADAS defect images |

## Loading

1. An app initialiser asks for flags at start-up. This can fail if the user has no token yet.
2. `FeatureFlagsEffects` asks again each time MSAL finishes and there is a signed-in account.

Until flags arrive, every flag is off. JSON files in `src/assets` hold local values, but they are used only if the app dispatches `fetchFeatureFlags({ local: true })`.

## Betas page

With the `betas` flag on, users can open `/betas` and switch flags on or off. A block list in the component hides a few. [ADR 0004](/adr/0004-betas-and-wrapper-routing) explains the approach. This changes only their current session: reloading, or a later refresh after sign-in, restores the backend's values.

## Using a flag

| Where | How |
| --- | --- |
| TypeScript | `featureToggleService.isFeatureEnabled('flag-key')` |
| Template | `*featureToggleName="FeatureFlags.BETAS"` |
| Route | `FeatureToggleGuard` with `data: { featureToggleName: 'flag-key' }` |

## Adding and retiring

To add a flag, add it to the `FeatureFlags` enum, the backend config and the local JSON files, then list it here. To retire one, remove the checks and the unused branch as well as the enum value.
