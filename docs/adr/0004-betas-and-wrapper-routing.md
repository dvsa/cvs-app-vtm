---
okf:
  type: decision
description: Why old and new screens share one route through wrapper components, and why users can opt in to betas.
---

# ADR 0004: Betas opt-in and wrapper routing

- Status: Accepted
- Date: 2025-07-28 (CB2-18695, merged)

## Context

The technical record redesign changed the search, create, view, amend and review screens. The team needed the old and new versions to run together so that they could:

- switch back quickly if the new version had a problem
- release a screen at a time
- keep the existing automation tests working during development
- let some users try the new screens in production first

The first idea was to give the new screens their own routes and redirect users to them.

## Decision

**Wrapper components.** Each route loads a small wrapper that checks a feature flag and shows the old or new screen. Addresses do not change.

```ts
template: `
	@if (useV2) {
		<app-test-record-v2 />
	} @else {
		<app-create-test-record />
	}
`
```

**An opt-in betas page.** Users can turn flags on for themselves from the home page. The page itself is behind the `betas` flag.

## Alternatives considered

| Option | Outcome |
| --- | --- |
| Redirect to new routes | Rejected. Every component that links to a screen would need to know about the redirect. |
| Pilot by giving some users access to preprod | Not chosen. Opt-in happens in the environment people already use. |
| Opt-out betas, on by default | Not chosen |

## Consequences

- A wrapper allows any number of versions, and each screen can switch on its own.
- Both versions must be maintained until the old one is deleted. The [technical record wrappers](/adr/0003-technical-records-off-dynamic-forms) went in December 2026.
- The same pattern is now used for test records, in `create-test-record-wrapper` and `test-record-wrapper`. There the choice depends on the test type as well as a flag.
- Opting in lasts only for the session, because the flags are held in the store and fetched again on reload.
- The betas page lists every flag the backend returns, except those in a small block list in `src/app/features/betas/betas.component.ts`. Any flag added to the backend config therefore appears to users with access to the page.

See [Feature flags](/technical/feature-flags).

## Sources

- Confluence: [Routing option for redesign tech record](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/930252179)
- Jira [CB2-18695](https://dvsa.atlassian.net/browse/CB2-18695), pull request [#1961](https://github.com/dvsa/cvs-app-vtm/pull/1961), proof of concept [#1955](https://github.com/dvsa/cvs-app-vtm/pull/1955)
- Checked against the code on 23 December 2026.
