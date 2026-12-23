---
okf:
  type: overview
description: What VTM does, how it fits with VTA and the CVS backend, and what it does not do.
---

# What VTM is for

VTM is the back-office half of CVS. Testers in the field record tests on the [VTA iOS app](https://github.com/dvsa/cvs-app-mobile). DVSA office staff use VTM to look after the records those tests depend on, and to correct or add test results.

## What staff can do

The home page, "Select activity", offers up to five activities. Each one appears only if the user has the [role](/business/users-and-roles) or feature flag for it.

| Activity | What it is for |
| --- | --- |
| Search for a technical record | Find a vehicle, view and amend its record, manage its tests, and issue plates, letters and certificates |
| Create a new technical record | Add one vehicle |
| Create a batch of technical records | Add or update many near-identical HGVs, trailers or PSVs together |
| Reference Data Administration | Manage the options forms offer, such as tyre codes and body makes |
| Opt-in to betas | Turn unfinished features on for the current session |

## The two main records

- A **technical record** describes a vehicle: its identity, dimensions, weights, axles, tyres, approvals and more. See [Technical records](/business/technical-records).
- A **test result** describes one test of that vehicle: who tested it, where, when, the outcome, and any defects. See [Test records](/business/test-records).

They affect each other. A vehicle needs a complete enough technical record before it can be tested, and some passed tests promote a provisional record to current.

## How it fits with VTA

| | VTM | VTA |
| --- | --- | --- |
| Used by | DVSA office staff | Vehicle testers on site |
| Platform | Web | iOS |
| Technical records | View, create, amend, archive | View |
| Tests | Contingency and desk-based tests, amendments, cancellations | Tests carried out during a site visit |

Both apps use the same backend, so a change made in VTM can reach a tester on their next search. A record can also be [hidden from VTA](/business/technical-records#visibility-in-vta) while it is being corrected.
