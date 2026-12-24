---
okf:
  type: guide
description: What reference data is, who can change it and which screens use it.
---

# Reference data

Reference data is the set of options forms offer, such as tyre codes, vehicle makes and countries of registration. Staff can change it in VTM without a release. [ADR 0001](/adr/0001-reference-data-administration) records how this came about.

## Managing it

From "Reference Data Administration" a user picks a type, then can:

| Task | Role |
| --- | --- |
| Browse and search items | `ReferenceData.View` |
| See deleted items | `ReferenceData.View` |
| Add an item | `ReferenceData.Amend` |
| Amend an item | `ReferenceData.Amend` |
| Delete an item, with a reason | `ReferenceData.Amend` |

The list of types is itself reference data, of type `REFERENCE_DATA_ADMIN_TYPE`. It also describes the fields on each type's form. A new type can therefore appear on the page without a change to VTM.

## Types used directly by VTM

`src/app/models/reference-data.model.ts` lists the types that forms load by name:

- brakes
- HGV, PSV and trailer makes
- tyres and tyre load index
- countries of registration
- reasons for abandoning, by vehicle or test family
- users, for choosing a tester

Changing an item affects every form that uses its type. VTM caches reference data in the browser session and clears the cache for a type when the user changes it. Other users see the change after they reload.
