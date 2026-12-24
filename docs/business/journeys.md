---
okf:
  type: guide
description: Step-by-step journeys through VTM, from search to submitting a change.
---

# User journeys

## Find a vehicle

1. Choose "Search for a technical record".
2. Enter a VIN, VRM or trailer ID.
3. If needed, open "Filter results" to search by one criterion only (VIN, VRM, trailer ID or partial VIN) or to include archived records.
4. Open a result to see the technical record, its history and its test records.

## Create a technical record

1. Enter the VIN, the VRM or trailer ID, the status and the vehicle type.
2. VTM checks that the VRM or trailer ID is not in use, and looks for other records with the same VIN.
3. Enter the rest of the record's details.
4. Submit.

A duplicate VIN is only a warning: the user can confirm and carry on. A duplicate VRM or trailer ID is an error. Instead of typing a VRM or trailer ID, the user can ask for a C, T or Z number to be generated when the record is submitted.

To create many similar records, see [Batch create](/business/batch-create).

## Amend a technical record

1. Open the record and choose to change it.
2. Give the reason: correcting an error, or a notifiable alteration is needed. A provisional record skips this step and is treated as a notifiable alteration.
3. Change the fields and fill in the reason for creation.
4. Review the changes on the summary page.
5. Submit. VTM opens the new version of the record.

VIN, VRM, vehicle type, status and VTA visibility each have their own page. See [Technical records](/business/technical-records).

## Create a contingency test

1. From a technical record, choose to create a test.
2. Pick the test type.
3. Enter the test details, defects or required standards.
4. Review, then submit.

VTM stops the user at step 1 if the record is hidden in VTA or does not hold enough data to be tested. See [Test records](/business/test-records).

## Amend a test result

1. Open the test result from the vehicle's record.
2. Give the reason: the test type is wrong, or the test details are wrong.
3. Make the change, review it and submit.

Earlier versions stay available from the test's history.

## Issue a document

| Document | Vehicles | Started from |
| --- | --- | --- |
| Plate | HGVs and heavy trailers | Plates section of the technical record |
| Letter of authorisation | Heavy trailers | Letter of authorisation section |
| ADR certificate | HGVs, LGVs and heavy trailers | ADR certificates section |

Plates and letters go to the applicant's email address on the record. If there is none, they go to the signed-in user.
