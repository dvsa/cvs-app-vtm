---
okf:
  type: reference
description: The NgRx slices, how records are loaded and edited, and what survives a page reload.
---

# State management

VTM uses NgRx. `src/app/store/index.ts` defines the full state and `src/app/store/app-store.module.ts` registers it.

## Slices

| Folder in `src/app/store` | Holds |
| --- | --- |
| `technical-records` | The open technical record, the draft being edited, and which sections are expanded |
| `tech-record-search` | Search results |
| `test-records` | Test results for the open vehicle, the test being edited, and recalls |
| `test-types`, `test-stations`, `defects`, `required-standards` | Lists from the backend |
| `reference-data` | Reference data items by type |
| `batch` | The current batch and the outcome for each vehicle |
| `user` | Name, email, IDs and roles of the signed-in user |
| `feature-flags` | Flags for this session |
| `global-error`, `global-warning`, `spinner` | Shell state |
| `logs` | Log entries waiting to be sent |
| `router` | Current route, from NgRx router-store |

## What survives a reload

Only `logs`. A meta-reducer in `app-store.module.ts` copies that slice to local storage. Everything else is loaded again, and an unsaved draft is lost.

## Editing a technical record

```mermaid
flowchart TD
    A["Record loaded into<br/>technical-records"] --> B["techRecordCleanResolver<br/>copies it to the draft"]
    B --> C["Section forms<br/>update the draft"]
    C --> D["Review page compares<br/>draft with original"]
    D -- submit --> E["updateTechRecord"]
    E --> F["PUT request"]
    F --> G["Open the new version"]
```

The original stays in the store untouched, which is what makes the change summary possible. `updateEditingTechRecordCancel` drops the draft.

## Editing a test result

The older forms write each change to the store. The newer forms keep the values in signal forms on `TestService` and copy them to the store after 100 milliseconds without a change, and at once on review and submit.

## Rules worth knowing

- NgRx freezes state in development builds, so changing a selected object in place throws an error.
- Effects must catch errors inside the inner observable. Otherwise one failure stops the effect for the rest of the session.
- To add a slice, follow the steps in the "NgRx store" section of `AGENTS.md`.
- Set `EnableDevTools` to use the Redux DevTools extension. It keeps the last 25 states.
