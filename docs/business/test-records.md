---
okf:
  type: concept
description: How VTM creates, amends and cancels test results, and how a result changes the technical record.
---

# Test records

A test result belongs to a vehicle's system number. Most are recorded in VTA. VTM adds results that could not be entered there, and corrects existing ones.

## Kinds of test

| Kind | When it is used |
| --- | --- |
| Contingency | The test took place, but was not recorded in VTA at the time |
| Desk-based | Work assessed from documents, without a physical test |

The user picks a test type from the same list the backend gives VTA. The test type decides which sections and rules apply. VTM groups the test type IDs in `src/app/models/testTypeId.enum.ts`.

## Before a test can start

VTM shows an alert and stops if:

- the technical record is hidden in VTA, or
- the record's completeness is not `complete` or `testable`.

## Outcomes

| Outcome | Meaning |
| --- | --- |
| Pass | The vehicle met the standard |
| Fail | It did not |
| PRS | Pass after rectification at station: defects were fixed during the test |
| Abandoned | The test was not finished. The user must give a reason. |

## Defects and required standards

Most tests record **defects** chosen from the inspection manual categories. IVA and MSVA inspections record **required standards** instead, which depend on the vehicle's EU category. Some specialist tests also accept free-text custom defects.

## Recalls

For HGVs, PSVs and trailers, VTM checks for outstanding manufacturer recalls. If there is one, the test page tells the user to ask the presenter to arrange a free repair. A failed lookup does not block the test.

## Tests that change the record

A first test, notifiable alteration, COIF or IVA that passes or is PRS turns a provisional record into the current one. VTM warns the user before they submit. The backend makes that change after it accepts the result, so VTM then checks for the new record: first after 3 seconds, then at growing intervals of up to 5 seconds.

## Amending and cancelling

An amendment starts with a reason:

- **Incorrect test type**: choose the right type, then complete the fields it needs.
- **Test details**: change the existing fields.

Each amendment keeps the earlier version, which can be opened from the test's history. Cancelling a result needs the `TestResult.Amend` role and changes its status from `submitted` to `cancelled`.

## Photos and videos

Users can download media that testers captured in VTA:

- dangerous defects
- approval (IVA and MSVA) media and certificate photos
- the VTG15 form for vehicles carrying dangerous goods
- advanced driver assistance system (ADAS) defects, behind the `adas-images-on-defects` flag

Media is kept for a limited time. Defect media is shown as expired once the test ended 15 or more months ago. The period for approval media depends on the vehicle. See [Media and documents](/technical/media-and-documents).
