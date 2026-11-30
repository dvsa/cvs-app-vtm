import { ReasonForNotLoading } from '@dvsa/cvs-type-definitions/types/v1/enums/reasonForNotLoading.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { UnladenBodyType } from '@dvsa/cvs-type-definitions/types/v1/enums/unladenBodyType.enum.js';
import { VehicleLoadStatusType } from '@dvsa/cvs-type-definitions/types/v1/enums/vehicleLoadStatus.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import { AnnualFirstTestBuilder } from '../../builders/annual-first-test.builder';
import { brakePerformanceDefect } from '../../builders/helpers/test-defects';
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

// Cross-references annual/first creation, failed tests, retests, prohibition clearance and amendment automation.
const types = [
	{
		id: '94',
		singleAxleId: '40',
		name: 'Annual test',
		taxonomy: ['Annual test'],
		centralDocs: false,
		loadStatus: true,
	},
	{
		id: '53',
		singleAxleId: '98',
		name: 'Paid annual test retest',
		displayName: 'Paid annual retest',
		taxonomy: ['Retest', 'Annual test retest', 'Paid retest'],
		centralDocs: false,
		loadStatus: false,
	},
	{
		id: '54',
		singleAxleId: '99',
		name: 'Part paid annual test retest',
		displayName: 'Part paid annual retest',
		taxonomy: ['Retest', 'Annual test retest', 'Part paid retest'],
		centralDocs: false,
		loadStatus: false,
	},
	{
		id: '70',
		singleAxleId: '107',
		name: 'Paid prohibition clearance (full inspection with certification)',
		taxonomy: ['Prohibition clearance', 'Full inspection/ Fee', 'With certification'],
		centralDocs: false,
		loadStatus: true,
	},
	{
		id: '76',
		singleAxleId: '113',
		name: 'Paid prohibition clearance (retest with certification)',
		taxonomy: ['Prohibition clearance', 'Retest', 'Paid', 'With certification'],
		centralDocs: false,
		loadStatus: false,
	},
	{
		id: '79',
		singleAxleId: '116',
		name: 'Part paid prohibition clearance (retest with certification)',
		taxonomy: ['Prohibition clearance', 'Retest', 'Part paid', 'With certification'],
		centralDocs: false,
		loadStatus: false,
	},
	{ id: '95', singleAxleId: '41', name: 'First test', taxonomy: ['First test'], centralDocs: true, loadStatus: false },
	{
		id: '65',
		singleAxleId: '103',
		name: 'Paid first test retest',
		taxonomy: ['Retest', 'First test retest', 'Paid retest'],
		centralDocs: true,
		loadStatus: false,
	},
	{
		id: '66',
		singleAxleId: '104',
		name: 'Part paid first test retest',
		taxonomy: ['Retest', 'First test retest', 'Part paid retest'],
		centralDocs: true,
		loadStatus: false,
	},
	{
		id: '82',
		singleAxleId: '119',
		name: 'Paid prohibition clearance on first test (full inspection with certification)',
		taxonomy: [
			'Prohibition clearance',
			'Prohibition clearance on first test',
			'Full Inspection/ Fee - With certification',
		],
		centralDocs: true,
		loadStatus: false,
	},
	{
		id: '83',
		singleAxleId: '120',
		name: 'Paid retest prohibition clearance on first test',
		taxonomy: ['Prohibition clearance', 'Prohibition clearance on first test', 'Retest - Paid'],
		centralDocs: true,
		loadStatus: false,
	},
];

interface AnnualFirstScenario {
	vehicleType: 'hgv' | 'trl';
	axles: number;
	type: (typeof types)[number];
}

const vehicles = [
	{ vehicleType: 'hgv', axles: 2 },
	{ vehicleType: 'trl', axles: 2 },
	{ vehicleType: 'trl', axles: 1 },
] as const;

const test = apiTest.extend<{
	scenario: AnnualFirstScenario;
	annualFirst: { record: CreatedTechnicalRecord; builder: AnnualFirstTestBuilder };
}>({
	scenario: [{ ...vehicles[0], type: types[0] }, { option: true }],
	annualFirst: async ({ technicalRecordsApi, testResultsApi, scenario }, use) => {
		const builder =
			scenario.vehicleType === 'hgv'
				? new HgvBuilder().current().testable().withVrm()
				: new TrlBuilder().current().testable().withTrailerId();
		if (scenario.type.centralDocs) builder.provisional();
		const vehicle = builder.build({
			techRecord_noOfAxles: scenario.axles,
			techRecord_axles: Array.from({ length: scenario.axles }, (_, index) => ({ axleNumber: index + 1 })),
		});
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new AnnualFirstTestBuilder(vehicle, record, visit, {
				...scenario.type,
				id: scenario.axles === 1 ? scenario.type.singleAxleId : scenario.type.id,
			}),
		});
	},
});

async function selectTest(pages: PageFactory, record: CreatedTechnicalRecord, scenario: AnnualFirstScenario) {
	await startContingencyTest(pages, record, scenario.type.taxonomy);
	await expect(pages.page).toHaveURL(
		(url) => url.searchParams.get('testType') === (scenario.axles === 1 ? scenario.type.singleAxleId : scenario.type.id)
	);
}

async function fillTest(pages: PageFactory, expected: TestResultSchema) {
	const type = expected.testTypes[0];
	const passing = type.testResult === TestResults.PASS || type.testResult === TestResults.PRS;
	const load = type.loadStatus;
	// Projected load-status radios use kebab-case IDs, not their displayed enum values.
	await fillContingencyTest(pages, expected, {
		issueRequired: passing ? type.centralDocs?.issueRequired : undefined,
		...load,
		vehicleLoadStatus: load?.vehicleLoadStatus?.toLowerCase().replaceAll(' ', '-').replaceAll('%', ''),
	});
}

async function verifyDetails(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema) {
	const type = expected.testTypes[0];
	const savedType = saved.testTypes[0];
	expect(savedType.testTypeId).toBe(type.testTypeId);
	expect(savedType.testResult).toBe(type.testResult);
	if (type.testResult === TestResults.ABANDONED) {
		expect(savedType.reasonForAbandoning?.replace(/\.$/, '')).toBe(type.reasonForAbandoning);
		expect(savedType.additionalCommentsForAbandon).toBe(type.additionalCommentsForAbandon);
	}
	expect(savedType.defects.map((defect) => [defect.deficiencyRef, defect.prs])).toEqual(
		type.defects.map((defect) => [defect.deficiencyRef, defect.prs])
	);
	if (type.loadStatus) {
		expect(savedType.loadStatus).toEqual(type.loadStatus);
		await expect(pages.viewTestResultPage.value('vehicleLoadStatus')).toHaveText(
			type.loadStatus.vehicleLoadStatus ?? ''
		);
		if (type.loadStatus.vehicleLoadStatus === VehicleLoadStatusType.UNLADEN) {
			await expect(pages.viewTestResultPage.value('unladenBodyType')).toHaveText(
				type.loadStatus.otherUnladenBodyType ?? type.loadStatus.unladenBodyType ?? ''
			);
			await expect(pages.viewTestResultPage.value('reasonForNotLoading')).toHaveText(
				type.loadStatus.otherReasonForNotLoading ?? type.loadStatus.reasonForNotLoading ?? ''
			);
		}
	} else {
		await expect(pages.viewTestResultPage.value('vehicleLoadStatus')).toBeHidden();
	}
	if (type.centralDocs) {
		expect(savedType.centralDocs?.issueRequired).toBe(type.centralDocs.issueRequired);
		if (type.testResult === TestResults.FAIL) {
			await expect(pages.viewTestResultPage.value('issueRequired')).toBeHidden();
		} else {
			await expect(pages.viewTestResultPage.value('issueRequired')).toHaveText(
				type.centralDocs.issueRequired ? 'Yes' : 'No'
			);
		}
	}
	for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
		const date = type[field]?.slice(0, 10);
		if (!date) continue;
		expect(savedType[field]?.slice(0, 10)).toBe(date);
		const [year, month, day] = date.split('-');
		await expect(pages.viewTestResultPage.value(field)).toHaveText(`${day}/${month}/${year}`);
	}
	if (type.testResult === TestResults.PASS || type.testResult === TestResults.PRS) {
		expect(savedType.certificateNumber).toBeTruthy();
		if (type.centralDocs?.issueRequired) {
			// First-test APIs allocate a certificate number, but the view hides it pending central issue.
			await expect(pages.viewTestResultPage.value('certificate')).toHaveText('-');
			await expect(pages.viewTestResultPage.value('issueRequired')).toHaveText('Yes');
			expect(savedType.certificateNumber).toBe(savedType.testNumber);
			expect(savedType.secondaryCertificateNumber).toBe('000000');
		} else {
			await expect(pages.viewTestResultPage.value('certificate')).toHaveText(savedType.certificateNumber ?? '');
			await expect(pages.page.locator('#test-certificate-link')).toBeVisible();
		}
	}
	await pages.viewTestResultPage.defects.open();
	if (type.defects.length) {
		const row = pages.viewTestResultPage.defects.content.getByRole('row').last();
		await expect(row).toContainText(type.defects[0].deficiencyRef);
		await expect(row.locator('app-tag')).toHaveText(['major', type.defects[0].prs ? 'Yes' : 'No']);
	} else {
		await expect(pages.viewTestResultPage.defects.content).toContainText('No defects');
	}
}

async function createTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: AnnualFirstScenario,
	expected: TestResultSchema,
	api: TestResultsApi
) {
	await selectTest(pages, record, scenario);
	const form = pages.createTestResultPage;
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: scenario.vehicleType === 'hgv' });
	await form.test.open();
	await expect(form.test.fields.testResult.locator).toBeHidden();
	await expect(form.test.fields.prohibitionIssued.locator).toBeHidden();
	await expect(form.test.fields.certificateNumber.locator).toBeHidden();
	await expect(form.test.fields.vehicleLoadStatus.locator).toBeVisible({ visible: !!expected.testTypes[0].loadStatus });
	await expect(form.seatbelts.locator).toBeHidden();
	await expect(form.weights.locator).toBeHidden();
	await fillTest(pages, expected);
	if (expected.testTypes[0].testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}
	return verifyCreatedTest(pages, record, scenario, expected, api);
}

async function verifyCreatedTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: AnnualFirstScenario,
	expected: TestResultSchema,
	api: TestResultsApi
) {
	await verifySavedContingencyTest(
		pages,
		expected,
		[expected.reasonForCreation ?? ''],
		expected.testTypes[0].testResult,
		scenario.type.displayName ?? scenario.type.name
	);
	const id = new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!id) throw new Error('Saved test URL must contain the test result ID.');
	const saved = await api.get(record.systemNumber, id);
	await verifyDetails(pages, expected, saved);
	return saved;
}

async function verifyAmendedTest(
	pages: PageFactory,
	original: TestResultSchema,
	expected: TestResultSchema,
	api: TestResultsApi
) {
	const originalResult = original.testTypes[0].testResult;
	if (!originalResult) throw new Error('Amendment verification requires the original test result.');
	const reasons = [expected.reasonForCreation ?? '', original.reasonForCreation ?? ''];
	for (const reload of [false, true]) {
		if (reload) await pages.page.reload();
		await pages.viewTestResultPage.accordions.open();
		await verifyContingencyTest(pages, expected, reasons);
	}
	const saved = await api.get(original.systemNumber, original.testResultId);
	await verifyDetails(pages, expected, saved);
	expect(saved.testHistory).toHaveLength(1);
	expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(original.testTypes[0].testResult);
	if (original.testTypes[0].centralDocs) {
		expect(saved.testHistory?.[0].testTypes[0].centralDocs).toEqual(original.testTypes[0].centralDocs);
	}
	await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
	await expect(pages.viewTestResultPage.result).toHaveText(new RegExp(`^\\s*${originalResult}\\s*$`, 'i'));
	await pages.viewTestResultPage.accordions.open();
	await verifyContingencyTest(pages, original, []);
	if (original.testTypes[0].centralDocs && original.testTypes[0].testResult === TestResults.PASS) {
		await expect(pages.viewTestResultPage.value('issueRequired')).toHaveText(
			original.testTypes[0].centralDocs.issueRequired ? 'Yes' : 'No'
		);
	}
}

test.describe(
	'Groups 9 and 10 annual and first contingency tests',
	{
		tag: ['@regression', '@test-result', '@contingency', '@group-9-10'],
	},
	() => {
		test.setTimeout(60_000);

		for (const vehicle of vehicles) {
			for (const type of types) {
				test.describe(
					`${vehicle.vehicleType.toUpperCase()} ${vehicle.axles} axle ${type.name}`,
					{
						tag: type.centralDocs ? ['@group-9-10-central-docs'] : [],
					},
					() => {
						const scenario = { ...vehicle, type };
						test.use({ scenario });
						test('creates a PASS with the correct test type and persisted details', async ({
							page,
							annualFirst,
							testResultsApi,
						}) => {
							await createTest(
								new PageFactory(page),
								annualFirst.record,
								scenario,
								annualFirst.builder.build(),
								testResultsApi
							);
						});
						if (type.centralDocs) {
							test('creates a PASS with documents issued centrally', async ({ page, annualFirst, testResultsApi }) => {
								await createTest(
									new PageFactory(page),
									annualFirst.record,
									scenario,
									annualFirst.builder.documentsIssuedCentrally().build(),
									testResultsApi
								);
							});
						}
					}
				);
			}
		}

		for (const vehicle of [vehicles[0], vehicles[2]]) {
			for (const type of [types[0], types[6]]) {
				const scenario = { ...vehicle, type };
				test.describe(
					`${vehicle.vehicleType.toUpperCase()} ${type.name} outcomes`,
					{
						tag: type.centralDocs ? ['@group-9-10-central-docs'] : [],
					},
					() => {
						test.use({ scenario });
						for (const result of ['fail', 'prs', 'abandoned'] as const) {
							test(`creates ${result.toUpperCase()} with persisted outcome details`, async ({
								page,
								annualFirst,
								testResultsApi,
							}) => {
								await createTest(
									new PageFactory(page),
									annualFirst.record,
									scenario,
									annualFirst.builder[result]().build(),
									testResultsApi
								);
							});
						}

						for (const originalResult of ['pass', 'fail'] as const) {
							const amendedResult = originalResult === 'pass' ? 'fail' : 'pass';
							test(`amends ${originalResult.toUpperCase()} to ${amendedResult.toUpperCase()} and preserves history`, async ({
								page,
								annualFirst,
								testResultsApi,
							}) => {
								const pages = new PageFactory(page);
								const original = await testResultsApi.create(annualFirst.builder[originalResult]().build());
								await openTechnicalRecord(pages, annualFirst.record);
								await viewContingencyTest(pages, type.name);
								await startTestAmendment(pages);
								const reason = `Correct ${type.name} result from ${originalResult} to ${amendedResult}`;
								const expected = annualFirst.builder[amendedResult]().withReason(reason).build();
								if (amendedResult === 'fail') {
									await addDefect(pages, expected.testTypes[0].defects[0]);
								} else {
									await pages.amendTestResultPage.defects.open();
									await pages.amendTestResultPage.defects.defectLinks.click();
									await pages.editDefectPage.removeButton.click();
									await expect(pages.amendTestResultPage.defects.defectLinks).toHaveCount(0);
									const expiry = new Date(Date.now() + 350 * 24 * 60 * 60_000).toISOString();
									expected.testTypes[0].testExpiryDate = expiry;
									expected.testTypes[0].testAnniversaryDate = expiry;
									await pages.amendTestResultPage.test.fill({
										testExpiryDate: expiry,
										testAnniversaryDate: expiry,
										issueRequired: type.centralDocs ? false : undefined,
									});
								}
								await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: reason });
								await submitContingencyTest(pages, 'PUT');
								await verifyAmendedTest(pages, original, expected, testResultsApi);
							});
						}

						test('cancels a submitted test and records history', async ({ page, annualFirst, testResultsApi }) => {
							const pages = new PageFactory(page);
							const original = await testResultsApi.create(annualFirst.builder.build());
							await openTechnicalRecord(pages, annualFirst.record);
							await viewContingencyTest(pages, type.name);
							await pages.viewTestResultPage.cancelTestButton.click();
							const reason = `${type.name} submitted against the wrong vehicle`;
							await pages.confirmCancelTestPage.reason.fill(reason);
							await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
							await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
							await verifySavedContingencyTest(
								pages,
								original,
								[reason, original.reasonForCreation ?? ''],
								'cancelled'
							);
							await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
							await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
							const cancelled = await testResultsApi.get(original.systemNumber, original.testResultId);
							expect(cancelled.testStatus).toBe('cancelled');
							expect(cancelled.reasonForCancellation).toBe(reason);
							expect(cancelled.testHistory).toHaveLength(1);
						});
					}
				);
			}
		}

		test.describe('Central document workflows', { tag: '@group-9-10-central-docs' }, () => {
			for (const vehicle of [vehicles[0], vehicles[2]]) {
				const scenario = { ...vehicle, type: types[7] };
				test.describe(`${vehicle.vehicleType.toUpperCase()} paid first test retest`, () => {
					test.use({ scenario });

					test('creates a PRS with documents issued centrally', async ({ page, annualFirst, testResultsApi }) => {
						await createTest(
							new PageFactory(page),
							annualFirst.record,
							scenario,
							annualFirst.builder.prs().documentsIssuedCentrally().build(),
							testResultsApi
						);
					});

					for (const result of ['fail', 'abandoned'] as const) {
						test(`clears central document issue when recording ${result.toUpperCase()}`, async ({
							page,
							annualFirst,
							testResultsApi,
						}) => {
							const pages = new PageFactory(page);
							const initial = annualFirst.builder.documentsIssuedCentrally().build();
							await selectTest(pages, annualFirst.record, scenario);
							const expected = annualFirst.builder[result]().documentsIssuedCentrally(false).build();
							if (result === 'fail') {
								await pages.createTestResultPage.test.fill({ issueRequired: true });
								await fillTest(pages, expected);
								await pages.createTestResultPage.test.open();
								await expect(pages.createTestResultPage.test.fields.issueRequired.locator).toBeHidden();
								await submitContingencyTest(pages, 'POST');
							} else {
								await fillTest(pages, initial);
								await abandonContingencyTest(pages, expected);
							}
							await verifyCreatedTest(pages, annualFirst.record, scenario, expected, testResultsApi);
						});
					}

					for (const initialIssue of [false, true]) {
						test(`amends central document issue from ${initialIssue ? 'Yes to No' : 'No to Yes'} and preserves history`, async ({
							page,
							annualFirst,
							testResultsApi,
						}) => {
							const pages = new PageFactory(page);
							const original = await createTest(
								pages,
								annualFirst.record,
								scenario,
								annualFirst.builder.documentsIssuedCentrally(initialIssue).build(),
								testResultsApi
							);
							await startTestAmendment(pages);
							const expected = annualFirst.builder
								.documentsIssuedCentrally(!initialIssue)
								.withReason(`Correct central document issue to ${!initialIssue}`)
								.build();
							const expiry = new Date(Date.now() + 350 * 24 * 60 * 60_000).toISOString();
							expected.testTypes[0].testExpiryDate = expiry;
							expected.testTypes[0].testAnniversaryDate = expiry;
							await pages.amendTestResultPage.test.fill({
								issueRequired: !initialIssue,
								testExpiryDate: expiry,
								testAnniversaryDate: expiry,
							});
							await pages.amendTestResultPage.notes.fill({
								additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded,
							});
							await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
							await submitContingencyTest(pages, 'PUT');
							await verifyAmendedTest(pages, original, expected, testResultsApi);
						});
					}

					test('amends a central-issue PASS to FAIL and clears the request', async ({
						page,
						annualFirst,
						testResultsApi,
					}) => {
						const pages = new PageFactory(page);
						const original = await createTest(
							pages,
							annualFirst.record,
							scenario,
							annualFirst.builder.documentsIssuedCentrally().build(),
							testResultsApi
						);
						await startTestAmendment(pages);
						const expected = annualFirst.builder
							.fail()
							.documentsIssuedCentrally(false)
							.withReason('Correct central-issue test to a failure')
							.build();
						await addDefect(pages, expected.testTypes[0].defects[0]);
						await pages.amendTestResultPage.test.open();
						await expect(pages.amendTestResultPage.test.fields.issueRequired.locator).toBeHidden();
						await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
						await submitContingencyTest(pages, 'PUT');
						await verifyAmendedTest(pages, original, expected, testResultsApi);
					});

					test('cancels a centrally issued test and retains the original request in history', async ({
						page,
						annualFirst,
						testResultsApi,
					}) => {
						const pages = new PageFactory(page);
						const original = await createTest(
							pages,
							annualFirst.record,
							scenario,
							annualFirst.builder.documentsIssuedCentrally().build(),
							testResultsApi
						);
						await pages.viewTestResultPage.cancelTestButton.click();
						const reason = 'Central document issue requested against the wrong vehicle';
						await pages.confirmCancelTestPage.reason.fill(reason);
						await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
						await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
						await verifySavedContingencyTest(pages, original, [reason, original.reasonForCreation ?? ''], 'cancelled');
						await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
						await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
						const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
						expect(saved.testStatus).toBe('cancelled');
						expect(saved.reasonForCancellation).toBe(reason);
						expect(saved.testHistory).toHaveLength(1);
						expect(saved.testHistory?.[0].testTypes[0].centralDocs).toEqual(original.testTypes[0].centralDocs);
					});
				});
			}
		});

		const loads = [
			{
				vehicle: vehicles[0],
				load: {
					vehicleLoadStatus: VehicleLoadStatusType.UNLADEN,
					unladenBodyType: UnladenBodyType.BOX,
					reasonForNotLoading: ReasonForNotLoading.PERISHABLE_GOODS,
				},
			},
			{
				vehicle: vehicles[2],
				load: {
					vehicleLoadStatus: VehicleLoadStatusType.UNLADEN,
					unladenBodyType: UnladenBodyType.OTHER,
					otherUnladenBodyType: 'Specialist exhibition trailer',
					reasonForNotLoading: ReasonForNotLoading.OTHER,
					otherReasonForNotLoading: 'Demonstration vehicle without a load',
				},
			},
			{
				vehicle: vehicles[0],
				load: {
					vehicleLoadStatus: VehicleLoadStatusType.PARTIALLY_LADEN,
					partiallyLadenReason: 'Only part of the consignment was available',
				},
			},
			{ vehicle: vehicles[2], load: { vehicleLoadStatus: VehicleLoadStatusType.PARTIALLY_LADEN_50_TO_65 } },
			{ vehicle: vehicles[0], load: { vehicleLoadStatus: VehicleLoadStatusType.LOAD_SIMULATED_PARTIALLY_LADEN } },
			{ vehicle: vehicles[2], load: { vehicleLoadStatus: VehicleLoadStatusType.LOAD_SIMULATED_FULLY_LADEN } },
		];
		for (const { vehicle, load } of loads) {
			const scenario = { ...vehicle, type: types[0] };
			test.describe(`${vehicle.vehicleType.toUpperCase()} annual load status ${load.vehicleLoadStatus}`, () => {
				test.use({ scenario });
				test('persists load status and its conditional details', async ({ page, annualFirst, testResultsApi }) => {
					await createTest(
						new PageFactory(page),
						annualFirst.record,
						scenario,
						annualFirst.builder.withLoadStatus(load).build(),
						testResultsApi
					);
				});
			});
		}

		for (const vehicle of [vehicles[0], vehicles[2]]) {
			test.describe(`${vehicle.vehicleType.toUpperCase()} paid annual retest after brake failure`, () => {
				const scenario = { ...vehicle, type: types[0] };
				test.use({ scenario });
				test('requires and persists load status for a recent major brake failure', async ({
					page,
					annualFirst,
					testResultsApi,
					technicalRecordsApi,
				}) => {
					const failed = annualFirst.builder.fail(brakePerformanceDefect()).build();
					const start = new Date(Date.parse(failed.testStartTimestamp) - 24 * 60 * 60_000).toISOString();
					const end = new Date(Date.parse(failed.testEndTimestamp) - 24 * 60 * 60_000).toISOString();
					failed.testStartTimestamp = start;
					failed.testEndTimestamp = end;
					failed.testTypes[0].testTypeStartTimestamp = start;
					failed.testTypes[0].testTypeEndTimestamp = end;
					await testResultsApi.create(failed);
					await expect
						.poll(async () => (await technicalRecordsApi.getCurrent(failed.systemNumber)).createdTimestamp, {
							message: 'Waiting for annual-result processing to update the current technical record',
						})
						.not.toBe(annualFirst.record.createdTimestamp);
					const expected = annualFirst.builder.pass().build();
					expected.testTypes[0].testTypeId = vehicle.axles === 1 ? types[1].singleAxleId : types[1].id;
					expected.testTypes[0].name = types[1].name;
					expected.testTypes[0].testTypeName = types[1].name;
					await createTest(
						new PageFactory(page),
						await technicalRecordsApi.getCurrent(annualFirst.record.systemNumber),
						{ ...scenario, type: types[1] },
						expected,
						testResultsApi
					);
				});
			});

			test.describe(`${vehicle.vehicleType.toUpperCase()} required load-status details`, () => {
				const scenario = { ...vehicle, type: types[0] };
				test.use({ scenario });
				test('blocks review without required conditional load details', async ({ page, annualFirst }) => {
					const pages = new PageFactory(page);
					await selectTest(pages, annualFirst.record, scenario);
					const expected = annualFirst.builder.build();
					delete expected.testTypes[0].loadStatus;
					await fillTest(pages, expected);
					const form = pages.createTestResultPage;
					await form.test.fill({ vehicleLoadStatus: vehicle.vehicleType === 'hgv' ? 'unladen' : 'partially-laden' });
					await form.reviewButton.click();
					await expect(form.errorSummary).toContainText(
						vehicle.vehicleType === 'hgv' ? 'Body type' : 'Partially laden reason'
					);
					if (vehicle.vehicleType === 'hgv') {
						await expect(form.errorSummary).toContainText('Reason for not loading');
					}
					await expect(page.getByText('Check your answers before submitting the test', { exact: true })).toBeHidden();
				});
			});
		}
	}
);
