---
okf:
  type: decision
description: Why technical record sections moved from the Dynamic Form Service to ordinary Angular components.
---

# ADR 0003: Technical records move off the Dynamic Form Service

- Status: Accepted, completed on 2026-12-18
- Date: 2024-11-25 (CB2-14457, first section merged)

## Context

The Dynamic Form Service (DFS) builds forms from trees of `FormNode` objects. The [design page](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/726303228) recorded these problems:

- DFS had grown so complicated that small screen and logic changes were hard.
- That slowed new features and bug fixing. Work needed in both apps was usually estimated higher for VTM than for VTA.
- VTM often looked slow in demonstrations.

## Decision

Replace DFS in technical records with ordinary Angular components and reactive forms, one section at a time.

- A parent component owns the form group and talks to the store.
- Each section is a child component that adds its own controls.
- Shared controls and directives replace the options that `FormNode` used to provide.
- Each section is released behind its own feature flag, so it can be turned off if something goes wrong.

ADR (dangerous goods) went first, as the proof of concept.

## How it went

| When | What |
| --- | --- |
| November 2024 | ADR section ([#1640](https://github.com/dvsa/cvs-app-vtm/pull/1640)) |
| December 2024 to June 2025 | The other sections, and removal of old ones as they went live |
| July 2025 onwards | A visual redesign of the same screens, using [wrapper components](/adr/0004-betas-and-wrapper-routing) |
| September 2026 | Batch create redesign, starting with [#2485](https://github.com/dvsa/cvs-app-vtm/pull/2485) |
| December 2026 | Old technical record and batch screens deleted ([#2629](https://github.com/dvsa/cvs-app-vtm/pull/2629)) |

## Consequences

- Technical record sections live in `src/app/forms/custom-sections-v2`. The `v2` in the name is a leftover: there is no other version for technical records.
- The final clean-up removed over 23,000 lines. For two years the app carried two versions of many screens, and fixes sometimes had to be made in both.
- DFS itself is still in the app, for older test record screens and [reference data](/adr/0001-reference-data-administration). Test records are moving to [signal forms](/adr/0008-signal-forms-for-test-results) instead.

See [Forms](/technical/forms) for which approach to use now.

## Sources

- Confluence: [VTM Dynamic Form Service](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/726303228), [Refactor DFS: technical record](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/754745374)
- Jira [CB2-14457](https://dvsa.atlassian.net/browse/CB2-14457), [CB2-21669](https://dvsa.atlassian.net/browse/CB2-21669)
- Checked against the code on 23 December 2026.
