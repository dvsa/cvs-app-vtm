---
name: dfs-migration-2
description: Migrate a DFS test type group from the legacy V1 test-record flow to the V2 flow. Use when asked to migrate a test group, test-type group, or its fields and validation to V2.
---

# Migrating a DFS Test Type Group to V2

Migrate the requested test type group from the legacy templates into the existing V2 test-record flow. Preserve field behavior, validation, ordering, and saved data across create, view, amend, and abandon journeys. Make focused changes, connect every required surface, and verify the result with relevant tests.

## Inputs and boundaries

Identify the requested test type group and the feature branch containing its V1 implementation. If either is unclear, ask the user before changing code. Keep the migration scoped to that group and the shared code or tests that must change to support it.

Before editing:

1. Inspect the current branch and `git status`; preserve all existing user changes.
2. Run `nvm i` and confirm the project Node version is active.
3. Ensure the feature branch is up to date with `develop` and has no merge conflicts. Do not discard local work or force a branch update. Resolve conflicts only when the correct resolution is clear; if not, stop and give the user a specific prompt describing the conflicting files and decision needed.
4. If changing branches or updating from `develop` could affect uncommitted work, stop and ask before proceeding.

## Workflow

### 1. Trace the V1 behavior

Find the group's V1 implementation and trace its use through the relevant templates and components. Use the actual group identifier and imports to find the complete path; do not assume there is only one template per group.

Inspect:

- `src/app/forms/templates/test-records/master.template.ts` for fields and sections used by the existing/view/amend form.
- `src/app/forms/templates/test-records/create-master.template.ts` for create-specific fields and ordering.
- The group's section templates, including any create, amend, specialist, desk-based, contingency, or hidden/required variants.
- Referenced field definitions, validators, conditional visibility, status/outcome logic, and any mapping or persistence code reached by those templates.

Build a field inventory before editing. For each field or section, record its source, whether it is present in create and amend/view, display order, input/control type, requiredness, validation rules, conditional visibility, and any status-dependent behavior. Note any differences between create and amend rather than silently collapsing them.

### 2. Trace the V2 conventions and wiring

Inspect both V2 entry points and their templates:

- `src/app/features/test-records/create/views/create-test-record-wrapper/create-test-record-v2/`
- `src/app/features/test-records/amend/views/test-record-wrapper/test-record-v2/`

Follow the group’s path from routing or feature eligibility through the V2 form model, section rendering, child GOV.UK components, and submit/save handling. Look at existing V2 sections and analogous migrated groups before adding new patterns. Confirm whether a field belongs in a shared V2 section or a group-specific section, and reuse existing controls, validators, and helpers.

Check that the requested group is actually eligible for V2 in every relevant flow. A field implementation is incomplete if the group cannot reach its V2 form, the section is not rendered, or its value is lost or incorrectly mapped on save.

For each inventory item, follow every gating predicate from the selected test type ID through the form field's hidden/disabled state to the actual DOM and validation. In particular, audit shared predicates for result and prohibition visibility, date applicability, and the choice between ordinary defects, custom defects, and required standards. Do not treat available radio options or a component's existence as evidence that the field is rendered.

### 3. Define behavior and ordering

Compare V1 and V2 field inventories. Preserve the intended order separately for create and amend/view; use the actual V2 accordion and section rendering order rather than assuming field declaration order controls display order.

For every field, confirm:

- Initial value and display formatting are correct for create and existing records.
- Required, optional, and conditional rules match the source behavior.
- Validators run at the right time and show the expected error state and message.
- Hidden or inapplicable fields do not unexpectedly block submission or retain stale values that affect the outcome.
- Values survive review, submit, reload/view, and amendment as appropriate.
- The V2 component controls support the same input semantics, accessibility, and keyboard behavior.

Explicitly trace how field ordering, visibility, and validation change with test status and outcome. At minimum, cover these amend transitions:

| Existing result | Amended result |
| --- | --- |
| Pass | Abandon |
| Pass | Fail |
| Fail | Pass |
| Fail | Abandon |

Also check create and amend flows for all outcomes supported by this group. Do not infer behavior from labels alone; follow the form state, validators, reducer/service mapping, and save payload.

### 4. Implement the migration

Make the smallest complete change that follows the established V2 architecture. Add or update the V2 section/component only where needed, and wire it into the correct create and amend/view render paths. Keep create-only and amend-only behavior explicit when they differ.

Check all related surfaces affected by the new fields:

- V2 form models and field metadata
- Section visibility and display ordering
- Validators and status/outcome transitions
- Review/summary presentation
- Submit, amend, abandon, and persistence mapping
- Existing V1 behavior for groups that have not migrated

When a legacy section is absent, confirm its V2 fields are hidden and cannot impose required validation (including expiry and anniversary dates on passed amendments). For specialist defects, compare the exact legacy variant: reference number, labels, requiredness, lengths, and result-versus-defect consistency rules may differ from additional defects. Validate against the live form collection so adding or removing defects immediately updates the result error.

Avoid broad shared-flow changes unless necessary. If a shared change is needed, identify other consumers and add regression coverage for them.

### 5. Test and verify

Update the closest existing unit tests and add focused tests for the changed behavior. Cover, as applicable:

- Field presence, order, and visibility in create and amend/view
- Required and invalid values, conditional validators, and error messages
- Each of the four amend transitions above, including fields that become hidden or required
- Review/save mapping and persisted values
- The group being selected for V2, plus unaffected groups if shared logic changed

For each newly routed group, exercise the actual V2 wrapper and rendered DOM in create and amend: assert the result choices and prohibition controls appear, the correct defects section appears and the other does not, and controls accept values. Verify missing required answers block Review and valid records without inapplicable dates reach Review. Test defect fields and boundaries, pass/fail/PRS consistency both before and after adding or removing defects, and review/save/reload preservation of all defect fields. Keep regression tests for existing consumers of shared components and validators. A predicate-only or options-array assertion is not a substitute for a rendering or journey test.

Run the relevant component/service/form unit tests first. Fix failures caused by the migration without weakening assertions or masking errors. If unrelated baseline failures remain, report them separately and do not claim they pass.

Then run the applicable project checks, using scripts defined in `package.json` (for example `npm run lint`, `npm run test:workflow -- --include='**/relevant.spec.ts'`, or `npm run build`). Confirm the exact test selector works for this repository before relying on it; if the runner does not support a selector, use the narrowest supported command. Do not install dependencies unless a required tool is missing.

### 6. Report completion or a blocker

Report the migrated group, the important behavior/wiring changed, and the exact checks run with their results. Call out any unverified flow, unrelated failing check, or remaining V1/V2 limitation.

If blocked, do not claim the migration is complete. Give the user a concrete prompt to resolve the blocker, including the file or decision involved, observed behavior, and the specific choice or action needed. Resume the migration after the user resolves it.
