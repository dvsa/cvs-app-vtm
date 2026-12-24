---
okf:
  type: decision
description: Why VTM fetches feature flags from the backend instead of shipping them in the build.
---

# ADR 0005: Remote feature flags

- Status: Accepted
- Date: 2025-08-19 (CB2-17504, merged)

## Context

VTM had feature flags from November 2023, held in one JSON file for each environment inside the app. Changing a flag meant changing the code and deploying again.

CVS had already chosen AWS AppConfig for feature flags in [architecture decision 055](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/460259368), so that flags could change separately from releases.

## Decision

Fetch flags from the backend at `GET /feature-flags/VTM`, which serves the VTM profile held in AWS AppConfig. Keep them in the store, and read them through `FeatureToggleService.isFeatureEnabled`.

The betas page builds its list from the response, not from a fixed list in the code.

## Consequences

- A flag can change in one environment without a VTM deployment. Users pick up the change when flags are next fetched.
- The request needs an access token. At start-up it can run before sign-in has finished, so `FeatureFlagsEffects` asks again once MSAL has settled. Until flags arrive, they all count as off.
- A failed request must not break the app. The error interceptor therefore ignores 500 responses from `/feature-flags/`.
- Removing a flag now takes two steps: the code, and AppConfig. A [May 2026 review](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/1201504340) found many flags still in AppConfig after the code had stopped using them.
- Local JSON files are still in `src/assets`, but only a `fetchFeatureFlags({ local: true })` action reads them.

See [Feature flags](/technical/feature-flags) for current flags. The mobile app made the matching decision in its own ADR 0001.

## Sources

- Jira [CB2-17504](https://dvsa.atlassian.net/browse/CB2-17504), pull request [#1868](https://github.com/dvsa/cvs-app-vtm/pull/1868), first flags [#1245](https://github.com/dvsa/cvs-app-vtm/pull/1245)
- Checked against the code on 23 December 2026.
