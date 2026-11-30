import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { Group348TestBuilder } from '../../builders/group-3-4-8-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	abandonContingencyTest,
	fillContingencyTest,
	startContingencyTest,
	startTestAmendment,
	submitContingencyTest,
	submitTestResult,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';

interface TestTypeScenario {
	vehicleType: 'psv' | 'hgv' | 'trl';
	id: string;
	name: string;
	taxonomy: readonly string[];
}

// Mirrors the automation suite; HGV/TRL notifiable alterations (47/48) use a separate template.
const scenarios: TestTypeScenario[] = [
	{
		vehicleType: 'psv',
		id: '38',
		name: 'Notifiable alteration check',
		taxonomy: ['Technical test', 'Notifiable alteration'],
	},
	{ vehicleType: 'psv', id: '30', name: 'Voluntary brake test', taxonomy: ['Voluntary test', 'Brake test'] },
	{
		vehicleType: 'psv',
		id: '33',
		name: 'Voluntary multi check (headlamp aim, smoke and brake test)',
		taxonomy: ['Voluntary test', 'Multi - check'],
	},
	{
		vehicleType: 'psv',
		id: '34',
		name: 'Voluntary speed limiter check',
		taxonomy: ['Voluntary test', 'Speed limiter check'],
	},
	{ vehicleType: 'psv', id: '32', name: 'Voluntary smoke test', taxonomy: ['Voluntary test', 'Smoke test'] },
	{
		vehicleType: 'psv',
		id: '31',
		name: 'Voluntary headlamp aim check',
		taxonomy: ['Voluntary test', 'Headlamp aim test'],
	},
	{ vehicleType: 'psv', id: '36', name: 'Voluntary Tempo 100', taxonomy: ['Voluntary test', 'Tempo 100'] },
	{ vehicleType: 'hgv', id: '85', name: 'Voluntary brake test', taxonomy: ['Voluntary test', 'Brake test'] },
	{ vehicleType: 'hgv', id: '86', name: 'Voluntary multi-check', taxonomy: ['Voluntary test', 'Multi - check'] },
	{
		vehicleType: 'hgv',
		id: '87',
		name: 'Voluntary Shaker plate check',
		taxonomy: ['Voluntary test', 'Shaker plate check'],
	},
	{
		vehicleType: 'hgv',
		id: '88',
		name: 'Voluntary Speed limiter check',
		taxonomy: ['Voluntary test', 'Speed limiter check'],
	},
	{ vehicleType: 'hgv', id: '89', name: 'Voluntary smoke test', taxonomy: ['Voluntary test', 'Smoke test'] },
	{
		vehicleType: 'hgv',
		id: '90',
		name: 'Voluntary headlamp aim test',
		taxonomy: ['Voluntary test', 'Headlamp aim test'],
	},
	{ vehicleType: 'trl', id: '85', name: 'Voluntary brake test', taxonomy: ['Voluntary test', 'Brake test'] },
	{
		vehicleType: 'trl',
		id: '87',
		name: 'Voluntary Shaker plate check',
		taxonomy: ['Voluntary test', 'Shaker plate check'],
	},
];

const test = apiTest.extend<{
	contingency: { record: CreatedTechnicalRecord; builder: Group348TestBuilder };
	scenario: TestTypeScenario;
}>({
	scenario: [scenarios[0], { option: true }],
	contingency: async ({ technicalRecordsApi, testResultsApi, scenario }, use) => {
		const vehicle =
			scenario.vehicleType === 'psv'
				? new PsvBuilder().current().testable().withVrm().build()
				: scenario.vehicleType === 'hgv'
					? new HgvBuilder().current().testable().withVrm().build()
					: new TrlBuilder().current().testable().withTrailerId().build();
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({ record, builder: new Group348TestBuilder(vehicle, record, visit, scenario) });
	},
});

async function verifyTest(
	pages: PageFactory,
	expected: TestResultSchema,
	reasons: string[],
	status: TestResults | 'cancelled' | null = expected.testTypes[0].testResult
): Promise<void> {
	const view = pages.viewTestResultPage;
	const type = expected.testTypes[0];
	if (!type.testTypeName) throw new Error('Expected test requires a test type name.');
	await expect(view.heading).toContainText(type.testTypeName);
	await expect(view.vin).toHaveText(expected.vin);
	const identifier = expected.trailerId ?? expected.vrm;
	if (!identifier) throw new Error('Expected test requires a vehicle identifier.');
	await expect(view.vrm).toHaveText(new RegExp(`^\\s*${identifier.replace(/ /g, '').split('').join('\\s*')}\\s*$`));
	await expect(view.result).toHaveText(new RegExp(`^\\s*${status}\\s*$`, 'i'));
	await expect(view.value('prohibitionIssued')).toHaveText(type.prohibitionIssued ? 'Yes' : 'No');
	await expect(view.value('additionalNotesRecorded')).toHaveText(type.additionalNotesRecorded ?? '');
	await expect(view.testFacility).toContainText(expected.testStationPNumber ?? '');
	const tester = expected.testerName ?? '';
	await expect(view.value('testerName')).toHaveText(tester.charAt(0).toUpperCase() + tester.slice(1));
	await expect(view.historyRows).toHaveCount(reasons.length);
	for (const [index, reason] of reasons.entries()) {
		await expect(view.historyRows.nth(index).locator('td').first()).toHaveText(reason);
	}
	if (status === TestResults.ABANDONED) {
		await expect(view.value('reasonForAbandoning')).toHaveText(`${type.reasonForAbandoning}.`);
		await expect(view.value('additionalCommentsForAbandon')).toHaveText(type.additionalCommentsForAbandon ?? '');
	} else {
		await expect(view.value('reasonForAbandoning')).toBeHidden();
	}
}

async function verifySavedTest(
	pages: PageFactory,
	expected: TestResultSchema,
	reasons = [expected.reasonForCreation ?? ''],
	status: TestResults | 'cancelled' | null = expected.testTypes[0].testResult
): Promise<void> {
	const name = expected.testTypes[0].testTypeName;
	if (!name) throw new Error('Expected test requires a test type name.');
	await viewContingencyTest(pages, name);
	await verifyTest(pages, expected, reasons, status);
	await pages.page.reload();
	await pages.viewTestResultPage.accordions.open();
	await verifyTest(pages, expected, reasons, status);
}

async function createTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: TestTypeScenario,
	expected: TestResultSchema
): Promise<void> {
	await startContingencyTest(pages, record, scenario.taxonomy);
	const form = pages.createTestResultPage;
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: scenario.vehicleType !== 'trl' });
	if (scenario.vehicleType === 'psv') {
		await expect(form.vehicle.fields.vtg15Required.locator).toBeHidden();
	} else {
		await expect(
			form.vehicle.fields.vtg15Required.locator.getByRole('radio', { name: 'No', exact: true })
		).toBeChecked();
	}
	await expect(form.seatbelts.locator).toBeHidden();
	await expect(form.defects.locator).toBeHidden();
	await form.test.open();
	await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
	await expect(form.test.fields.testResult.locator.getByRole('radio', { name: 'PRS', exact: true })).toBeHidden();
	await expect(form.test.fields.certificateNumber.locator).toBeHidden();
	await expect(form.test.fields.vehicleLoadStatus.locator).toBeHidden();
	const type = expected.testTypes[0];
	await fillContingencyTest(pages, expected, {
		testResult: type.testResult === TestResults.ABANDONED ? TestResults.PASS : type.testResult,
		prohibitionIssued: type.prohibitionIssued,
	});
	if (type.testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}
	await expect(pages.viewTechnicalRecordPage.testHistory.locator('#test-record-summary-result-0')).toHaveText(
		new RegExp(`^\\s*${type.testResult}\\s*$`, 'i')
	);
	await verifySavedTest(pages, expected);
}

test.describe(
	'Groups 3, 4 and 8 contingency tests',
	{
		tag: ['@regression', '@test-result', '@contingency', '@group-3-4-8'],
	},
	() => {
		test.setTimeout(60_000);

		for (const scenario of scenarios) {
			test.describe(`${scenario.vehicleType.toUpperCase()} ${scenario.name}`, () => {
				test.use({ scenario });

				test('creates a PASS contingency test and persists its details', async ({ page, contingency }) => {
					await createTest(new PageFactory(page), contingency.record, scenario, contingency.builder.build());
				});
			});
		}

		for (const vehicleType of ['psv', 'hgv', 'trl'] as const) {
			const scenario = scenarios.find(
				(item) => item.vehicleType === vehicleType && item.name === 'Voluntary brake test'
			);
			if (!scenario) throw new Error(`Missing brake test scenario for ${vehicleType}.`);
			test.describe(`${vehicleType.toUpperCase()} voluntary brake test outcomes`, () => {
				test.use({ scenario });

				test('creates a FAIL without defects and records a prohibition', async ({ page, contingency }) => {
					const expected = contingency.builder.fail().withProhibition().build();
					await createTest(new PageFactory(page), contingency.record, scenario, expected);
				});

				test('creates an ABANDONED test with a reason and notes', async ({ page, contingency }) => {
					await createTest(
						new PageFactory(page),
						contingency.record,
						scenario,
						contingency.builder.abandoned().build()
					);
				});

				test('amends a submitted PASS to FAIL and preserves the original version', async ({
					page,
					contingency,
					testResultsApi,
				}) => {
					const pages = new PageFactory(page);
					const original = await testResultsApi.create(contingency.builder.build());
					await openTechnicalRecord(pages, contingency.record);
					await viewContingencyTest(pages, scenario.name);
					await startTestAmendment(pages);
					const expected = contingency.builder
						.fail()
						.withProhibition()
						.withReason('Correct voluntary test result and prohibition')
						.build();
					await pages.amendTestResultPage.test.fill({ testResult: TestResults.FAIL, prohibitionIssued: true });
					await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
					await submitContingencyTest(pages, 'PUT');
					await pages.viewTestResultPage.accordions.open();
					const reasons = [expected.reasonForCreation ?? '', original.reasonForCreation ?? ''];
					await verifyTest(pages, expected, reasons);
					await pages.page.reload();
					await pages.viewTestResultPage.accordions.open();
					await verifyTest(pages, expected, reasons);
					const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
					expect(saved.testTypes[0].testResult).toBe(TestResults.FAIL);
					expect(saved.testTypes[0].prohibitionIssued).toBe(true);
					expect(saved.testTypes[0].defects).toBeUndefined();
					expect(saved.testHistory).toHaveLength(1);
					expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(TestResults.PASS);
					expect(saved.testHistory?.[0].testTypes[0].prohibitionIssued).toBe(false);
					await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
					await pages.viewTestResultPage.accordions.open();
					await expect(pages.viewTestResultPage.result).toHaveText(/pass/i);
					await expect(pages.viewTestResultPage.value('prohibitionIssued')).toHaveText('No');
				});

				test('cancels a submitted test and records its history', async ({ page, contingency, testResultsApi }) => {
					const pages = new PageFactory(page);
					const original = await testResultsApi.create(contingency.builder.build());
					await openTechnicalRecord(pages, contingency.record);
					await viewContingencyTest(pages, scenario.name);
					await pages.viewTestResultPage.cancelTestButton.click();
					const reason = 'Voluntary test submitted against the wrong vehicle';
					await pages.confirmCancelTestPage.reason.fill(reason);
					await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
					await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
					await verifySavedTest(pages, original, [reason, original.reasonForCreation ?? ''], 'cancelled');
					await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
					await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
					const cancelled = await testResultsApi.get(original.systemNumber, original.testResultId);
					expect(cancelled.testStatus).toBe('cancelled');
					expect(cancelled.reasonForCancellation).toBe(reason);
					expect(cancelled.testHistory).toHaveLength(1);
				});
			});
		}
	}
);
