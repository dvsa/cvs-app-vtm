---
okf:
  type: guide
description: How staff create or update many similar vehicles in one go, and what happens when one fails.
---

# Batch create

Batch create adds many HGVs, trailers or PSVs that share the same details. The user enters the shared details once and lists the vehicles.

## Steps

1. **Details**: vehicle status and vehicle type. Trailers also need a form type.
2. **Size**: how many vehicles. This cannot be changed later by going back.
3. **Identifiers**: enter only a VIN to create a record, or a VIN with a VRM or trailer ID to update an existing one.
4. **Technical record details**: the shared details, using the same sections as a single record.
5. **Summary**: progress, then the records that succeeded and failed.

Leaving the journey clears the batch.

## What happens on submit

VTM sends one request per vehicle. Each vehicle is tracked on its own as pending, created, updated or failed, so one failure does not undo the others. The summary page counts progress as requests finish and links to each record.

::: callout info "To confirm"
The home page says a batch can hold up to 40 records. The size and identifiers pages accept up to 41. The intended limit should be confirmed and the wording aligned.
:::

The state lives in the `batch` slice. See [State management](/technical/state-management).
