---
okf:
  type: decision
description: What made the initial bundle large, how it was cut by over a third, and how to keep it small.
---

# ADR 0006: Bundle size

- Status: Accepted
- Date: 2026-10-23 (merged)

## Context

The first download had grown because of a few habits, not because of features:

- Component stylesheets imported all of GOV.UK Frontend, so its CSS was repeated in many components.
- Lodash came from packages that cannot be tree-shaken.
- Compression used a browser version of Node's zlib, which also brought in replacements for `Buffer`, `stream` and `process`.
- The autocomplete library loaded at start-up, although only some forms use it.

## Decision

| Before | After |
| --- | --- |
| `govuk/all` in component styles | `govuk/base`, which has only variables and mixins |
| `lodash`, `lodash.merge`, `lodash.clonedeep` | Named imports from `lodash-es` |
| `browserify-zlib` and Node replacements | `pako` |
| Autocomplete in the first download | Loaded when needed, and fetched in the background once the browser is idle |

Unused dependencies and tooling were removed in the same change.

## Result

Measured in the pull request:

| Initial total | Before | After | Change |
| --- | --- | --- | --- |
| Raw | 3.29 MB | 1.91 MB | 42% smaller |
| Estimated transfer | 555.50 kB | 428.99 kB | 23% smaller |

## Consequences

- In component styles, import `govuk/base`. Only the global stylesheets import `govuk/all`.
- Import lodash functions by name from `lodash-es`. A default import brings the whole library back.
- Do not add a package that needs Node replacements in the browser.
- For a large library that few screens need, copy the pattern in `src/app/forms/components/autocomplete/load-accessible-autocomplete.ts`.
- `pako` had to produce the same base64 and gzip format the backend expects. Regression tests cover compatibility, Unicode and large bodies.

::: callout info "To confirm"
`angular.json` has no size budgets, so a future increase would not fail a build. Adding budgets would protect this work.
:::

## Sources

- Pull request [#2562](https://github.com/dvsa/cvs-app-vtm/pull/2562)
- Checked against the code on 23 December 2026.
