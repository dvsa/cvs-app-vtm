---
okf:
  type: decision
description: Why VTM moved its unit tests from Jest to Vitest, and what sharing one test environment requires.
---

# ADR 0007: Vitest for unit tests

- Status: Accepted
- Date: 2026-10-27 (CB2-21292, merged)

## Context

VTM ran its unit tests with Jest, through `jest-preset-angular`. The CVS mobile app had moved to Vitest in April 2026 under the paired ticket CB2-21291, so the two frontends still used different test tools.

Angular's own `@angular/build:unit-test` builder supports Vitest, which removes the need for a separate Jest preset and TypeScript transform.

## Decision

Move every VTM spec to Vitest, run through `@angular/build:unit-test` with jsdom.

- `npm test` runs `ng test`. Settings are in `angular.json` and `vitest.config.mts`.
- Specs use the Vitest globals (`describe`, `it`, `expect`, `vi`).
- Jest, its preset, its reporters and `ts-jest` were removed.
- Spec files share one environment (`isolate: false`) so that they run faster in parallel.

## Consequences

- Both CVS frontends share one test framework. `AGENTS.md` does not allow Jest APIs.
- Tests are built by the same Angular tooling as the app.
- With `isolate: false`, one spec can affect another. `test-providers.ts` resets NgRx selector overrides, but nothing undoes a change to an imported fixture. Tests must copy fixtures before changing them.
- `setup-vitest.ts` runs each test in a zone so that older `fakeAsync` tests keep working.

See [Testing](/development/testing).

## Sources

- Jira [CB2-21292](https://dvsa.atlassian.net/browse/CB2-21292), pull request [#2567](https://github.com/dvsa/cvs-app-vtm/pull/2567)
- Checked against the code on 23 December 2026.
