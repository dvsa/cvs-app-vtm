---
okf:
  type: reference
description: The roles VTM recognises and the screens and actions each one unlocks.
---

# Users and roles

Users sign in with their DVSA Microsoft account. Their access token carries a list of roles, and VTM uses those roles to decide which pages open and which buttons appear. The names are defined in `src/app/models/roles.enum.ts`.

`CVSFullAccess` grants everything. Every other role grants one kind of action.

| Role | Allows |
| --- | --- |
| `TechRecord.View` | Open the home page, search, and view technical records |
| `TechRecord.Create` | Create one technical record or a batch |
| `TechRecord.Amend` | Amend a record, change its VIN, VRM, vehicle type or VTA visibility, and generate plates and letters |
| `TechRecord.Archive` | Archive a record, or promote a provisional record to current |
| `TechRecord.Unarchive` | Bring an archived record back |
| `TestResult.View` | View test results |
| `TestResult.Amend` | Amend or cancel a test result |
| `TestResult.CreateContingency` | Create a contingency test |
| `TestResult.CreateDeskBased` | Generate an ADR certificate, and create desk-based tests |
| `ReferenceData.View` | Browse reference data |
| `ReferenceData.Amend` | Add, change and delete reference data |

Roles do not include each other. For example, the home page needs `TechRecord.View`, so a user holding only `ReferenceData.View` cannot open it.

::: callout info "To confirm"
Which staff groups hold which roles is managed outside this repo and is not recorded here.
:::

For how roles are read and checked, see [Authentication](/technical/authentication).
