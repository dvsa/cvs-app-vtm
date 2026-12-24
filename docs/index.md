---
okf:
  type: overview
description: Find the right guide for a VTM journey, a code change or a release.
---

# CVS Vehicle Testing Management

Vehicle Testing Management (VTM) is the web app DVSA staff use to create and maintain technical records and test results for the vehicles DVSA tests. It is part of the Commercial Vehicle Services (CVS) platform.

This site documents VTM for everyone who works on it: product owners and analysts who need to know what the app does, and developers who need to know how it works.

## Start here

| If you want to... | Read |
| --- | --- |
| Understand what VTM is for and who uses it | [What VTM is for](/business/overview), [Users and roles](/business/users-and-roles) |
| Follow a user through a task | [User journeys](/business/journeys) |
| Understand technical records | [Technical records](/business/technical-records), [Batch create](/business/batch-create) |
| Understand test results | [Test records](/business/test-records) |
| Change the options shown in forms | [Reference data](/business/reference-data) |
| Look up a term or acronym | [Glossary](/business/glossary) |
| Get the app running locally | [Local setup](/development/local-setup) |
| Understand the code | [Architecture](/technical/architecture), [Project structure](/technical/project-structure) |
| Change how a form works | [Forms](/technical/forms) |
| Add or change an API call | [Backend integration](/technical/backend-integration), [State management](/technical/state-management) |
| Hide unfinished work behind a flag | [Feature flags](/technical/feature-flags) |
| Trace an error or a slow request | [Observability](/technical/observability) |
| Write or fix a test | [Testing](/development/testing) |
| Ship a change | [Build and release](/development/build-and-release) |

## Why VTM is built this way

The decision records explain the larger changes, in date order.

| Decision | Date |
| --- | --- |
| [Reference data administration](/adr/0001-reference-data-administration) | June 2023 |
| [Biome replaces ESLint](/adr/0002-biome) | August 2024 |
| [Technical records off dynamic forms](/adr/0003-technical-records-off-dynamic-forms) | November 2024 |
| [Betas and wrapper routing](/adr/0004-betas-and-wrapper-routing) | July 2025 |
| [Remote feature flags](/adr/0005-remote-feature-flags) | August 2025 |
| [Bundle size](/adr/0006-bundle-size) | October 2026 |
| [Vitest for unit tests](/adr/0007-vitest) | October 2026 |
| [Signal forms for test results](/adr/0008-signal-forms-for-test-results) | November 2026 |

## VTM at a glance

```mermaid
flowchart LR
    User(["DVSA staff"]) --> VTM["VTM<br/>web app"]
    VTM -- "sign in" --> Entra["Microsoft Entra ID"]
    VTM -- "technical records, test results,<br/>reference data" --> API["CVS backend"]
    VTM -- "plates, letters,<br/>certificates, media" --> DR["Document retrieval"]
    API --> VTA["VTA<br/>testers' iOS app"]
```

| | |
| --- | --- |
| Platform | Web, in current desktop browsers |
| Stack | Angular 22, NgRx 22, GOV.UK Frontend 4 |
| Works offline | No. Every journey needs the CVS backend. |
| Source | [dvsa/cvs-app-vtm](https://github.com/dvsa/cvs-app-vtm) |
| Code conventions | [AGENTS.md](https://github.com/dvsa/cvs-app-vtm/blob/develop/AGENTS.md) |
| Sister app | [dvsa/cvs-app-mobile](https://github.com/dvsa/cvs-app-mobile), the Vehicle Testing App (VTA) |

## Working on these docs

The docs live in the repo's `docs/` folder and are built with docmd (`@docmd/core`). To preview them:

```bash
cd docs
npm install
npm start
```

`npm run build` validates every page and builds the static site into `docs/build`. Add new pages to the `navigation` list in `docs/docmd.config.ts`, or they will not appear in the sidebar.

### Machine-readable documentation

For a fresh checkout, start with `docs/llms.txt` or read the complete site in `docs/llms-full.txt`. Both link to local Markdown sources. Edit those sources and run `npm run build` in `docs/` to refresh the two tracked files.

The same build generates web versions under `docs/build/`, including `llms.json` and an Open Knowledge Format (OKF) bundle in `okf/`. These stay in the ignored build directory. If you serve the site on a different host or port, set `DOCMD_SITE_URL` to the site origin before building.

For each new page, add a short `description` and an `okf.type` such as `guide`, `reference` or `concept` in the YAML front matter. Run `npm run build` and check `docs/build/okf/_meta/lint-report.txt` for missing types or pages with no incoming links.
