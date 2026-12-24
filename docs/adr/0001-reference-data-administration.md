---
okf:
  type: decision
description: Why staff manage reference data inside VTM, using forms described by the data itself.
---

# ADR 0001: Reference data administration in VTM

- Status: Accepted
- Date: 2023-06-19 (CB2-7975, merged)

## Context

VTM forms depend on lists such as tyre codes, vehicle makes and countries of registration. The backend's reference data service already held them, but staff had no screen for changing an entry or seeing its history.

## Decision

Add a reference data area to VTM where staff can view, add, amend and delete entries, and see earlier versions.

One set of screens serves every type. The `REFERENCE_DATA_ADMIN_TYPE` resource describes each type, including its label and form fields, and VTM draws the form from that description.

## Consequences

- A new type can be managed in VTM by describing it in the data, without building a screen for it.
- Two roles separate viewing from changing: `ReferenceData.View` and `ReferenceData.Amend`.
- Records can refer to an entry that was later deleted, so forms must still show its value. Follow-up work covered this ([#1062](https://github.com/dvsa/cvs-app-vtm/pull/1062)), along with a list of deleted entries ([#1067](https://github.com/dvsa/cvs-app-vtm/pull/1067)) and search ([#1086](https://github.com/dvsa/cvs-app-vtm/pull/1086)).
- The screens still use the Dynamic Form Service, because the form is not known until the data arrives. This is separate from the technical record forms replaced in [ADR 0003](/adr/0003-technical-records-off-dynamic-forms).
- Not every list moved. A [2023 spike](https://dvsa.atlassian.net/wiki/spaces/HVT/pages/368836610) listed enums, such as body type and vehicle class, that could become reference data. Many are still enums in `src/app/models`.

See [Reference data](/business/reference-data) for how it works today.

## Sources

- Jira [CB2-7975](https://dvsa.atlassian.net/browse/CB2-7975), pull request [#1045](https://github.com/dvsa/cvs-app-vtm/pull/1045)
- Checked against the code on 23 December 2026.
