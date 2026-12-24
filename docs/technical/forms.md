---
okf:
  type: concept
description: The three form approaches in VTM, where each is used and how a test type picks one.
---

# Forms

Most of VTM is forms. Three approaches exist, because the app is moving from the oldest to the newest one area at a time. [ADR 0003](/adr/0003-technical-records-off-dynamic-forms) and [ADR 0008](/adr/0008-signal-forms-for-test-results) explain why.

| Approach | Used by | Where |
| --- | --- | --- |
| Dynamic Form Service (`FormNode`) | Older test record screens, reference data | `src/app/services/dynamic-forms`, `src/app/forms/templates` |
| Reactive forms | Technical records, create, batch | `src/app/forms/custom-sections-v2` |
| Signal forms | Newer test record screens | `src/app/features/test-records/custom-sections` |

## Dynamic Form Service

A template is a tree of `FormNode` objects that describes groups, controls and validators. `DynamicFormService` turns the tree into a form group and `DynamicFormGroupComponent` draws it. Each test type group has templates for creating and amending.

Do not add new templates. Change them only for an area that has not moved yet.

## Reactive forms for technical records

Each section is one component that handles viewing, editing and summary. The parent passes in the record and the mode. Sections build their own controls with Angular's form builder and use:

- `CommonValidatorsService` for general rules such as required, range and pattern
- `TechRecordValidatorsService` for rules that depend on the record
- `AdrValidatorsService` for ADR rules

## Signal forms for test results

`TestService` owns one form for the whole test result, and section components read and write through it. It also works out which fields apply, using computed signals such as `isGroup7` and `certificateNumberRules`. The `Modes` enum decides what a section shows: `create`, `edit`, `amend`, `view`, `summary` or `abandon`.

## Choosing old or new test screens

```mermaid
flowchart TD
    A["Open a test"] --> B{"testresultcreate<br/>flag on?"}
    B -- no --> Old["FormNode screens"]
    B -- yes --> C{"Test type in the<br/>allow list?"}
    C -- no --> Old
    C -- yes --> New["Signal form screens"]
```

`FeatureToggleService.shouldUseV2TestResults` makes this decision, and wrapper components load the matching screen. Creating and amending both use it. To move another test type group, add its IDs to the allow list once its sections are ready.

Desk-based groups, and specialist groups 3 and 5, are not in the allow list yet, although `TestService` already has rules for some of them.

## Showing errors

Submitting a form collects its errors and passes them to `GlobalErrorService`, which shows the GOV.UK error summary at the top of the page. Every error needs an `anchorLink` that matches the field's `id`, so that the link moves to the right field.

## Cleaning up input

Directives in `src/app/directives` tidy text as it is typed, for example `appToUppercase`, `appTrimWhitespace`, `appNoSpace`, `appNoEmojis` and the unicode sanitiser. Add these to a control rather than fixing the value on submit.
