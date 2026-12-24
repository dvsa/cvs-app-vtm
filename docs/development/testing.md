---
okf:
  type: guide
description: Unit test setup and conventions, the shared-environment trap, and where end-to-end tests live.
---

# Testing

## Unit tests

Tests use Vitest through Angular's `unit-test` builder, with jsdom. [ADR 0007](/adr/0007-vitest) covers the move from Jest.

| Task | Command |
| --- | --- |
| Run everything once, with coverage | `npm test` |
| Watch | `npm run test:watch` |
| Run one spec | `npx ng test --watch=false --include='src/path/to/__tests__/foo.spec.ts'` |

Specs sit in a `__tests__` folder next to the code. Shared fixtures and service mocks are in `src/mocks`.

## Tests share one environment

`vitest.config.mts` sets `isolate: false`, so spec files in a worker share their imports. This is faster, but a test that changes a shared object can break an unrelated one.

- Never change imported state or fixtures. Copy them with `structuredClone` in `beforeEach`.
- `test-providers.ts` refreshes each `MockStore` and resets selector overrides.
- `setup-vitest.ts` restores real timers after each test, and runs tests in a zone so that `fakeAsync` works.

If a test fails only in the full run, look for a changed fixture first.

## Patterns

- **Store:** `provideMockStore({ initialState: initialAppState })` with `store.overrideSelector(...)`.
- **Effects:** `provideMockActions(() => actions$)`.
- **Reducers and selectors:** call them directly.

## End-to-end tests

The Playwright suite lives in the separate `cvs-vtm-automation` repo. The CD workflow can run it after a deployment. It finds elements by `id` and `data-testid`, so do not rename or remove these.

## Before you push

Run the checks CI runs: lint, format check, tests with coverage, and a production build. See [Build and release](/development/build-and-release).
