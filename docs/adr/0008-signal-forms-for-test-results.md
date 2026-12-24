---
okf:
  type: decision
description: Why test results moved to one signal form on TestService, released one test type group at a time.
---

# ADR 0008: Signal forms for test results

- Status: Accepted, migration in progress
- Date: 2026-11-30 (CB2-20097, merged)

## Context

After [technical records](/adr/0003-technical-records-off-dynamic-forms) left the Dynamic Form Service (DFS), test results were the main area still using it. The reasons to move were the same: DFS made small changes hard and slowed bug fixing.

Test results are harder to move. Each test type group has its own mix of sections, required fields and rules, which also change between creating, amending, reviewing and abandoning.

A [2025 spike](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/932709561) set two principles:

- release by test type, so each step is small
- keep validation in one service, not spread across components

New test sections were first built in 2026 without signal forms, starting with [#2360](https://github.com/dvsa/cvs-app-vtm/pull/2360).

## Decision

Build test result sections with Angular signal forms (`@angular/forms/signals`).

- `TestService` holds one form for the whole test result, along with the current mode.
- Rules that depend on test type, vehicle or outcome are computed signals on that service.
- Sections in `src/app/features/test-records/custom-sections` read and write the shared form.
- `FeatureToggleService.shouldUseV2TestResults` decides which test types use the new screens. It needs the `testresultcreate` flag and an entry in the allow list.

## Consequences

- A field's rules are in one place, instead of repeated across a template for each group and mode.
- Moving a group means supporting its rules in `TestService`, then adding its IDs to the allow list. Groups 15 and 16 ([#2619](https://github.com/dvsa/cvs-app-vtm/pull/2619)) and specialist group 4 ([#2626](https://github.com/dvsa/cvs-app-vtm/pull/2626)) followed in December 2026.
- `TestService` grows with each group. It is the first place to look when a field appears or is required at the wrong time.
- Form values are copied to the store after a short delay, so code that reads the store must not assume it is current while the user types. Review and submit copy it at once.
- Until every group has moved, a change to test results may be needed in both the old templates and the new sections.
- Technical records keep reactive forms. There is no recorded decision to move them.

Desk-based groups and specialist groups 3 and 5 still use DFS. See [Forms](/technical/forms#choosing-old-or-new-test-screens).

## Sources

- Confluence: [DFS phase 4 spike](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/932709561), [Refactor DFS: contingency tests and batch creation](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/935362580)
- Jira [CB2-20097](https://dvsa.atlassian.net/browse/CB2-20097), pull request [#2604](https://github.com/dvsa/cvs-app-vtm/pull/2604)
- Checked against the code on 23 December 2026.
