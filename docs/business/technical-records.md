---
okf:
  type: concept
description: Technical record statuses, completeness, sections and the actions that change them.
---

# Technical records

A technical record describes one vehicle at one point in time. The pair `systemNumber` and `createdTimestamp` identifies a version: the system number stays with the vehicle, and each saved change has its own created timestamp. That is why both appear in the page address, `tech-records/:systemNumber/:createdTimestamp`.

## Statuses

| Status | Meaning |
| --- | --- |
| Provisional | Prepared, but not yet in force |
| Current | The record in force for the vehicle |
| Archived | Kept for history. It cannot be amended. |

```mermaid
flowchart TD
    P["Provisional"] -- "promote" --> C["Current"]
    P -- "archive" --> A["Archived"]
    C -- "archive" --> A
    A -- "unarchive" --> P
    A -- "unarchive" --> C
```

Promoting, archiving and unarchiving all need a written reason. When unarchiving, the user picks the status the record returns to.

A provisional record can also become current through testing: a first test, notifiable alteration, COIF or IVA that ends in a pass or pass after rectification at station (PRS) promotes it. See [Test records](/business/test-records#tests-that-change-the-record).

## Completeness

The backend works out how complete each record is, for example `complete` or `testable`. VTM allows a contingency test only when the value is one of those two.

## Visibility in VTA

A record can be hidden from VTA so that testers do not use it. A hidden record cannot have a contingency test created against it.

## Sections by vehicle type

"Heavy trailer" means a trailer whose EU category is not O1 or O2. The sections are laid out in `src/app/features/tech-record/components/tech-record/tech-record.component.html`.

| Section | HGV | PSV | Heavy trailer | LGV | Others |
| --- | --- | --- | --- | --- | --- |
| General vehicle details | Yes | Yes | Yes | Yes | Yes |
| Approval type, dimensions, weights, tyres, configuration, documents | Yes | Yes | Yes | | |
| Emissions and exemptions | Yes | Yes | | | |
| Seats and vehicle size, Disability Discrimination Act | | Yes | | | |
| Brakes | | Yes | Yes | | |
| Authorisation into service, purchasers, manufacturer, letter of authorisation | | | Yes | | |
| Plates | Yes | | Yes | | |
| ADR, ADR certificates | Yes | | Yes | Yes | |
| Last applicant | Yes | | Yes | Yes | Yes |
| Notes, record history, test records | Yes | Yes | Yes | Yes | Yes |

"Others" are cars, motorcycles and small trailers. Plates, certificates, letters and history appear when viewing, not when amending.

## Changing identity

**VIN.** Must be 3 to 21 alphanumeric characters. The letters O, I and Q are not allowed.

**VRM.** The user picks a reason first:

- *Cherished transfer*: the current VRM is archived on the record as a previous VRM. The user enters the new VRM and, if there is one, a third mark. For HGVs and PSVs this also updates the VRM on the latest test record where an annual test certificate has been generated.
- *Correcting an error*: the VRM was wrong, so it is replaced without being archived.

**Vehicle type.** Changing type replaces the sections that apply, so the user must complete and review the record again. A record with EU category O1 or O2 cannot be changed to a trailer (TRL).

## Plates, letters and certificates

- **Plates** need a reason: free replacement, replacement, destroyed, provisional, original or manual.
- **Letters of authorisation** are for heavy trailers only.
- **ADR certificates** can be new or a replacement, and need the `TestResult.CreateDeskBased` role.
