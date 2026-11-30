import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { RoadworthinessTestBuilder } from '../../builders/roadworthiness-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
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
	verifyContingencyTest,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { addDefect } from '../../workflows/test-result/defects/add-defect.workflow';

const types = {
	paid: { name: 'Paid roadworthiness retest', taxonomy: ['Retest', 'Roadworthiness retest', 'Paid retest'] },
	partPaid: {
		name: 'Part paid roadworthiness retest',
		taxonomy: ['Retest', 'Roadworthiness retest', 'Part Paid retest'],
	},
	voluntary: { name: 'Voluntary roadworthiness test', taxonomy: ['Voluntary test', 'Roadworthiness test'] },
};

interface RoadworthinessScenario {
	vehicleType: 'hgv' | 'trl';
	axles: number;
	id: '62' | '63' | '101' | '122' | '91';
	code: string;
	type: keyof typeof types;
	status?: 'current' | 'provisional';
}

// Matches create-roadworthiness-tests-and-retests.spec.ts, including axle-dependent IDs and code bands.
const scenarios: RoadworthinessScenario[] = [
	{ vehicleType: 'hgv', axles: 2, id: '62', code: 'QKV', type: 'paid' },
	{ vehicleType: 'hgv', axles: 3, id: '62', code: 'QPV', type: 'paid' },
	{ vehicleType: 'hgv', axles: 4, id: '62', code: 'QQV', type: 'paid' },
	{ vehicleType: 'trl', axles: 2, id: '62', code: 'QPT', type: 'paid' },
	{ vehicleType: 'trl', axles: 3, id: '62', code: 'QQT', type: 'paid' },
	{ vehicleType: 'trl', axles: 1, id: '101', code: 'QKT', type: 'paid' },
	{ vehicleType: 'hgv', axles: 2, id: '63', code: 'RUV', type: 'partPaid' },
	{ vehicleType: 'trl', axles: 1, id: '63', code: 'RUT', type: 'partPaid' },
	{ vehicleType: 'hgv', axles: 2, id: '122', code: 'QJV2', type: 'voluntary' },
	{ vehicleType: 'hgv', axles: 3, id: '122', code: 'QJV3', type: 'voluntary' },
	{ vehicleType: 'hgv', axles: 4, id: '122', code: 'QJV4', type: 'voluntary' },
	{ vehicleType: 'hgv', axles: 5, id: '122', code: 'QJV5', type: 'voluntary' },
	{ vehicleType: 'trl', axles: 2, id: '122', code: 'QJT2', type: 'voluntary' },
	{ vehicleType: 'trl', axles: 3, id: '122', code: 'QJT3', type: 'voluntary' },
	{ vehicleType: 'trl', axles: 4, id: '122', code: 'QJT4', type: 'voluntary' },
	{ vehicleType: 'trl', axles: 5, id: '122', code: 'QJT5', type: 'voluntary' },
	{ vehicleType: 'trl', axles: 1, id: '91', code: 'QJT1', type: 'voluntary' },
];

const test = apiTest.extend<{
	scenario: RoadworthinessScenario;
	roadworthiness: { record: CreatedTechnicalRecord; builder: RoadworthinessTestBuilder };
}>({
	scenario: [scenarios[0], { option: true }],
	roadworthiness: async ({ technicalRecordsApi, testResultsApi, scenario }, use) => {
		const builder =
			scenario.vehicleType === 'hgv'
				? new HgvBuilder().testable().withVrm()
				: new TrlBuilder().testable().withTrailerId();
		if (scenario.status === 'provisional') builder.provisional();
		const vehicle = builder.build({
			techRecord_noOfAxles: scenario.axles,
			techRecord_axles: Array.from({ length: scenario.axles }, (_, index) => ({ axleNumber: index + 1 })),
		});
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new RoadworthinessTestBuilder(vehicle, record, visit, { ...scenario, name: types[scenario.type].name }),
		});
	},
});

async function selectTest(pages: PageFactory, record: CreatedTechnicalRecord, scenario: RoadworthinessScenario) {
	await startContingencyTest(pages, record, types[scenario.type].taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === scenario.id);
	await expect(pages.createTestResultPage.page.locator('#test-name-full')).toContainText(`(${scenario.code})`);
}

async function verifyRoadworthiness(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	await verifySavedContingencyTest(pages, expected);
	await expect(pages.viewTestResultPage.heading).toContainText(`(${type.testCode?.toUpperCase()})`);
	await pages.viewTestResultPage.defects.open();
	if (type.defects.length) {
		const row = pages.viewTestResultPage.defects.content.getByRole('row').last();
		await expect(row).toContainText(type.defects[0].deficiencyRef);
		await expect(row.locator('app-tag')).toHaveText(['major', type.defects[0].prs ? 'Yes' : 'No']);
	} else {
		await expect(pages.viewTestResultPage.defects.content).toContainText('No defects');
	}
}

async function createRoadworthiness(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: RoadworthinessScenario,
	expected: TestResultSchema
): Promise<void> {
	await selectTest(pages, record, scenario);
	const form = pages.createTestResultPage;
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: scenario.vehicleType === 'hgv' });
	await form.test.open();
	await expect(form.test.fields.testResult.locator).toBeHidden();
	await expect(form.test.fields.prohibitionIssued.locator).toBeHidden();
	await expect(form.test.fields.certificateNumber.locator).toBeHidden();
	await expect(form.test.fields.vehicleLoadStatus.locator).toBeHidden();
	await expect(form.seatbelts.locator).toBeHidden();
	await expect(form.defects.locator).toBeVisible();
	await fillContingencyTest(pages, expected);
	if (expected.testTypes[0].testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}
	await expect(pages.viewTechnicalRecordPage.testHistory.locator('#test-record-summary-result-0')).toHaveText(
		new RegExp(`^\\s*${expected.testTypes[0].testResult}\\s*$`, 'i')
	);
	await verifyRoadworthiness(pages, expected);
}

test.describe(
	'Groups 6 and 11 roadworthiness contingency tests',
	{
		tag: ['@regression', '@test-result', '@contingency', '@group-6-11'],
	},
	() => {
		test.setTimeout(60_000);

		for (const scenario of scenarios) {
			test.describe(`${scenario.vehicleType.toUpperCase()} ${scenario.axles} axle ${types[scenario.type].name} (${scenario.id}, ${scenario.code})`, () => {
				test.use({ scenario });
				test('creates a PASS with the correct test code and weights', async ({ page, roadworthiness }) => {
					await createRoadworthiness(
						new PageFactory(page),
						roadworthiness.record,
						scenario,
						roadworthiness.builder.build()
					);
				});
			});
		}

		for (const vehicleType of ['hgv', 'trl'] as const) {
			const scenario = scenarios.find(
				(item) =>
					item.vehicleType === vehicleType &&
					item.type === 'voluntary' &&
					item.axles === (vehicleType === 'hgv' ? 2 : 1)
			);
			if (!scenario) throw new Error(`Missing voluntary roadworthiness scenario for ${vehicleType}.`);
			test.describe(`${vehicleType.toUpperCase()} roadworthiness outcomes`, () => {
				test.use({ scenario });

				test('creates a FAIL with an unrepaired major defect', async ({ page, roadworthiness }) => {
					await createRoadworthiness(
						new PageFactory(page),
						roadworthiness.record,
						scenario,
						roadworthiness.builder.fail().build()
					);
				});

				test('creates a PRS with a repaired major defect', async ({ page, roadworthiness }) => {
					await createRoadworthiness(
						new PageFactory(page),
						roadworthiness.record,
						scenario,
						roadworthiness.builder.prs().build()
					);
				});

				test('creates an ABANDONED test with a reason and notes', async ({ page, roadworthiness }) => {
					await createRoadworthiness(
						new PageFactory(page),
						roadworthiness.record,
						scenario,
						roadworthiness.builder.abandoned().build()
					);
				});

				for (const originalResult of ['pass', 'fail'] as const) {
					test(`amends ${originalResult.toUpperCase()} to ${originalResult === 'pass' ? 'FAIL' : 'PASS'} and preserves the original version`, async ({
						page,
						roadworthiness,
						testResultsApi,
					}) => {
						const pages = new PageFactory(page);
						if (originalResult === 'fail') roadworthiness.builder.fail();
						const original = await testResultsApi.create(roadworthiness.builder.build());
						await openTechnicalRecord(pages, roadworthiness.record);
						await viewContingencyTest(pages, types[scenario.type].name);
						await startTestAmendment(pages);
						const reason = `Correct roadworthiness result from ${originalResult} to ${originalResult === 'pass' ? 'fail' : 'pass'}`;
						const expected = (originalResult === 'pass' ? roadworthiness.builder.fail() : roadworthiness.builder.pass())
							.withReason(reason)
							.build();
						if (originalResult === 'pass') {
							await addDefect(pages, expected.testTypes[0].defects[0]);
						} else {
							await pages.amendTestResultPage.defects.open();
							await pages.amendTestResultPage.defects.defectLinks.click();
							await pages.editDefectPage.removeButton.click();
							await expect(pages.amendTestResultPage.defects.defectLinks).toHaveCount(0);
						}
						await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: reason });
						await submitContingencyTest(pages, 'PUT');
						const reasons = [reason, original.reasonForCreation ?? ''];
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, expected, reasons);
						await pages.page.reload();
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, expected, reasons);
						const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
						expect(saved.testTypes[0].testResult).toBe(expected.testTypes[0].testResult);
						expect(saved.testTypes[0].defects).toHaveLength(expected.testTypes[0].defects.length);
						expect(saved.weights).toMatchObject({ ...expected.weights });
						expect(saved.testHistory).toHaveLength(1);
						expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(original.testTypes[0].testResult);
						await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
						await pages.viewTestResultPage.accordions.open();
						await expect(pages.viewTestResultPage.result).toHaveText(new RegExp(originalResult, 'i'));
					});
				}

				test('cancels a submitted test and records its history', async ({ page, roadworthiness, testResultsApi }) => {
					const pages = new PageFactory(page);
					const original = await testResultsApi.create(roadworthiness.builder.build());
					await openTechnicalRecord(pages, roadworthiness.record);
					await viewContingencyTest(pages, types[scenario.type].name);
					await pages.viewTestResultPage.cancelTestButton.click();
					const reason = 'Roadworthiness test submitted against the wrong vehicle';
					await pages.confirmCancelTestPage.reason.fill(reason);
					await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
					await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
					await verifySavedContingencyTest(pages, original, [reason, original.reasonForCreation ?? ''], 'cancelled');
					await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
					await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
					const cancelled = await testResultsApi.get(original.systemNumber, original.testResultId);
					expect(cancelled.testStatus).toBe('cancelled');
					expect(cancelled.reasonForCancellation).toBe(reason);
					expect(cancelled.testHistory).toHaveLength(1);
				});
			});
		}

		for (const vehicleType of ['hgv', 'trl'] as const) {
			test.describe(`${vehicleType.toUpperCase()} provisional test availability`, () => {
				const scenario: RoadworthinessScenario = {
					vehicleType,
					axles: vehicleType === 'hgv' ? 2 : 1,
					id: vehicleType === 'hgv' ? '62' : '101',
					code: vehicleType === 'hgv' ? 'QKV' : 'QKT',
					type: 'paid',
					status: 'provisional',
				};
				test.use({ scenario });
				test('offers paid, part paid and voluntary roadworthiness tests', async ({ page, roadworthiness }) => {
					const pages = new PageFactory(page);
					for (const type of ['paid', 'partPaid', 'voluntary'] as const) {
						await selectTest(pages, roadworthiness.record, {
							...scenario,
							type,
							id: type === 'paid' ? scenario.id : type === 'partPaid' ? '63' : vehicleType === 'hgv' ? '122' : '91',
							code:
								type === 'paid'
									? scenario.code
									: type === 'partPaid'
										? vehicleType === 'hgv'
											? 'RUV'
											: 'RUT'
										: vehicleType === 'hgv'
											? 'QJV2'
											: 'QJT1',
						});
					}
				});
			});
		}
	}
);
