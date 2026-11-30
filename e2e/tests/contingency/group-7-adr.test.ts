import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { AdrTestBuilder } from '../../builders/adr-test.builder';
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

const types = [
	{ id: '50', name: 'ADR test', taxonomy: ['Technical test', 'ADR'] },
	{ id: '59', name: 'Paid ADR retest', taxonomy: ['Retest', 'ADR retest', 'Paid retest'] },
	{ id: '60', name: 'Free ADR retest', taxonomy: ['Retest', 'ADR retest', 'Free retest'] },
];

interface AdrScenario {
	vehicleType: 'hgv' | 'trl';
	type: (typeof types)[number];
	provisional?: boolean;
	adr?: boolean;
}

const test = apiTest.extend<{
	scenario: AdrScenario;
	vehicle: TechRecordType<'hgv' | 'trl', 'put'>;
	adrTest: { record: CreatedTechnicalRecord; builder: AdrTestBuilder };
	vehicleRecord: CreatedTechnicalRecord;
}>({
	scenario: [{ vehicleType: 'hgv', type: types[0] }, { option: true }],
	vehicle: async ({ scenario }, use) => {
		const builder =
			scenario.vehicleType === 'hgv'
				? new HgvBuilder().current().testable().withVrm()
				: new TrlBuilder().current().testable().withTrailerId();
		if (scenario.provisional) builder.provisional();
		if (scenario.adr !== false) builder.withAdrDetails();
		await use(builder.build());
	},
	vehicleRecord: async ({ technicalRecordsApi, vehicle }, use) => {
		await use(await technicalRecordsApi.create(vehicle));
	},
	adrTest: async ({ vehicle, vehicleRecord, testResultsApi, scenario }, use) => {
		const visit = await testResultsApi.getVisit();
		await use({
			record: vehicleRecord,
			builder: new AdrTestBuilder(vehicle, vehicleRecord, visit, scenario.type),
		});
	},
});

function displayDate(value: string): string {
	const [year, month, day] = value.slice(0, 10).split('-');
	return `${day}/${month}/${year}`;
}

async function selectAdrTest(pages: PageFactory, record: CreatedTechnicalRecord, type: AdrScenario['type']) {
	await startContingencyTest(pages, record, type.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === type.id);
}

async function fillAdrTest(pages: PageFactory, expected: TestResultSchema) {
	const type = expected.testTypes[0];
	const passing = type.testResult === TestResults.PASS || type.testResult === TestResults.PRS;
	await pages.createTestResultPage.vehicle.fill({
		vtg15Required: expected.vtg15?.vtg15Required ? 'vtg15RequiredTrue' : 'vtg15RequiredFalse',
	});
	await fillContingencyTest(pages, expected, {
		testResult: type.testResult === TestResults.ABANDONED ? TestResults.FAIL : type.testResult,
		issueRequired: passing ? type.centralDocs?.issueRequired : undefined,
		certificateNumber: passing ? type.certificateNumber : undefined,
		testExpiryDate: passing ? type.testExpiryDate : undefined,
		prohibitionIssued: type.prohibitionIssued,
	});
}

async function verifyAdrDetails(pages: PageFactory, expected: TestResultSchema) {
	const type = expected.testTypes[0];
	if (type.testResult === TestResults.PASS || type.testResult === TestResults.PRS) {
		if (!type.testExpiryDate) throw new Error('Passing ADR tests require an expiry date.');
		await expect(pages.viewTestResultPage.value('testExpiryDate')).toHaveText(displayDate(type.testExpiryDate));
		await expect(pages.viewTestResultPage.value('certificate')).toHaveText(
			type.centralDocs?.issueRequired ? '000000' : (type.certificateNumber ?? '')
		);
	}
	if (expected.vehicleType === 'hgv') {
		await expect(pages.viewTestResultPage.odometerReading).toHaveText(
			`${expected.odometerReading?.toLocaleString('en-GB')} km`
		);
	} else {
		await expect(pages.viewTestResultPage.odometerReading).toBeHidden();
	}
}

async function createAdrTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	scenario: AdrScenario,
	expected: TestResultSchema
) {
	await selectAdrTest(pages, record, scenario.type);
	const form = pages.createTestResultPage;
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: scenario.vehicleType === 'hgv' });
	await expect(form.defects.locator).toBeHidden();
	await expect(form.seatbelts.locator).toBeHidden();
	await expect(form.weights.locator).toBeHidden();
	await form.test.open();
	await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
	await expect(form.test.fields.testResult.locator.getByRole('radio', { name: 'PRS', exact: true })).toBeHidden();
	await expect(form.test.fields.vehicleLoadStatus.locator).toBeHidden();
	await fillAdrTest(pages, expected);
	const type = expected.testTypes[0];
	const passing = type.testResult === TestResults.PASS;
	await expect(form.test.fields.certificateNumber.locator).toBeVisible({
		visible: passing && !type.centralDocs?.issueRequired,
	});
	await expect(form.test.fields.testExpiryDate.locator).toBeVisible({ visible: passing });
	await expect(form.test.generateCertificateButton.locator).toBeVisible({ visible: passing });
	if (passing && type.centralDocs?.issueRequired) {
		await expect(
			form.notes.content.getByText('Enter a reason for issuing documents centrally', { exact: true })
		).toBeVisible();
	}
	if (type.testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}
	await expect(pages.viewTechnicalRecordPage.testHistory.locator('#test-record-summary-result-0')).toHaveText(
		new RegExp(`^\\s*${type.testResult}\\s*$`, 'i')
	);
	await verifySavedContingencyTest(pages, expected);
	await verifyAdrDetails(pages, expected);
}

test.describe(
	'Group 7 ADR contingency tests',
	{
		tag: ['@regression', '@test-result', '@contingency', '@group-7'],
	},
	() => {
		test.setTimeout(60_000);

		for (const vehicleType of ['hgv', 'trl'] as const) {
			for (const type of types) {
				test.describe(`${vehicleType.toUpperCase()} ${type.name}`, () => {
					const scenario: AdrScenario = { vehicleType, type };
					test.use({ scenario });
					for (const centrally of [false, true]) {
						test(`creates a PASS with ${centrally ? 'documents issued centrally' : 'an existing certificate'}`, async ({
							page,
							adrTest,
							testResultsApi,
						}) => {
							if (centrally) adrTest.builder.documentsIssuedCentrally();
							const expected = adrTest.builder.build();
							const pages = new PageFactory(page);
							await createAdrTest(pages, adrTest.record, scenario, expected);
							const testResultId = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
							if (!testResultId) throw new Error('Expected the saved test result ID in the view URL.');
							const saved = await testResultsApi.get(expected.systemNumber, testResultId);
							// ADR central issue persists certificate placeholders, not the UI-only centralDocs flag.
							expect(saved.testTypes[0].centralDocs).toBeUndefined();
							expect(saved.testTypes[0].certificateNumber).toBe(
								centrally ? '000000' : expected.testTypes[0].certificateNumber
							);
							expect(saved.testTypes[0].secondaryCertificateNumber).toBe(centrally ? '000000' : null);
							expect(saved.vtg15?.vtg15Required).toBe(false);
							expect(saved.testTypes[0].testExpiryDate?.slice(0, 10)).toBe(
								expected.testTypes[0].testExpiryDate?.slice(0, 10)
							);
						});
					}
				});
			}

			test.describe(`${vehicleType.toUpperCase()} ADR outcomes`, () => {
				const scenario: AdrScenario = { vehicleType, type: types[0] };
				test.use({ scenario });

				test('creates a FAIL without certificate or expiry and records a prohibition', async ({ page, adrTest }) => {
					await createAdrTest(
						new PageFactory(page),
						adrTest.record,
						scenario,
						adrTest.builder.fail().withProhibition().build()
					);
				});

				test('creates an ABANDONED test with a reason and notes', async ({ page, adrTest }) => {
					await createAdrTest(new PageFactory(page), adrTest.record, scenario, adrTest.builder.abandoned().build());
				});

				test('requires a certificate number and expiry for a non-central PASS', async ({ page, adrTest }) => {
					const pages = new PageFactory(page);
					const expected = adrTest.builder.build();
					await selectAdrTest(pages, adrTest.record, scenario.type);
					await fillAdrTest(pages, expected);
					await pages.createTestResultPage.test.fill({ certificateNumber: '', testExpiryDate: '' });
					await pages.createTestResultPage.reviewButton.click();
					await expect(
						pages.createTestResultPage.errorSummary.getByRole('link', { name: /Certificate number/i })
					).toBeVisible();
					await expect(
						pages.createTestResultPage.errorSummary.getByRole('link', { name: /Expiry Date/i })
					).toBeVisible();
					await expect(page.getByText('Check your answers before submitting the test', { exact: true })).toBeHidden();
				});

				for (const result of [TestResults.FAIL, TestResults.PASS, TestResults.PRS]) {
					const originalResult = result === TestResults.PASS ? TestResults.FAIL : TestResults.PASS;
					test(`amends ${originalResult.toUpperCase()} to ${result.toUpperCase()} and preserves its history`, async ({
						page,
						adrTest,
						testResultsApi,
						technicalRecordsApi,
					}) => {
						const pages = new PageFactory(page);
						if (result === TestResults.PASS) adrTest.builder.fail();
						const original = await testResultsApi.create(adrTest.builder.build());
						await openTechnicalRecord(pages, await technicalRecordsApi.getCurrent(adrTest.record.systemNumber));
						await viewContingencyTest(pages, scenario.type.name);
						await startTestAmendment(pages);
						if (result === TestResults.PASS) adrTest.builder.pass();
						else if (result === TestResults.FAIL) adrTest.builder.fail().withProhibition();
						else adrTest.builder.prs();
						const reason = `Correct ADR result to ${result}`;
						const expected = adrTest.builder.withReason(reason).build();
						await pages.amendTestResultPage.test.fill({
							testResult: result,
							issueRequired: result === TestResults.FAIL ? undefined : false,
							certificateNumber: expected.testTypes[0].certificateNumber,
							testExpiryDate: expected.testTypes[0].testExpiryDate,
							prohibitionIssued: expected.testTypes[0].prohibitionIssued,
						});
						await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: reason });
						await submitContingencyTest(pages, 'PUT');
						const reasons = [reason, original.reasonForCreation ?? ''];
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, expected, reasons);
						await pages.page.reload();
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, expected, reasons);
						await verifyAdrDetails(pages, expected);
						const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
						expect(saved.testTypes[0].testResult).toBe(result);
						expect(saved.testTypes[0].prohibitionIssued).toBe(expected.testTypes[0].prohibitionIssued);
						expect(saved.testHistory).toHaveLength(1);
						expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(originalResult);
						await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
						await expect(pages.viewTestResultPage.result).toHaveText(new RegExp(originalResult, 'i'));
						await pages.viewTestResultPage.accordions.open();
						await verifyAdrDetails(pages, original);
						await expect(pages.viewTestResultPage.value('prohibitionIssued')).toHaveText(
							original.testTypes[0].prohibitionIssued ? 'Yes' : 'No'
						);
					});
				}

				test('cancels a submitted test and records its history', async ({
					page,
					adrTest,
					testResultsApi,
					technicalRecordsApi,
				}) => {
					const pages = new PageFactory(page);
					const original = await testResultsApi.create(adrTest.builder.build());
					await openTechnicalRecord(pages, await technicalRecordsApi.getCurrent(adrTest.record.systemNumber));
					await viewContingencyTest(pages, scenario.type.name);
					await pages.viewTestResultPage.cancelTestButton.click();
					const reason = 'ADR test submitted against the wrong vehicle';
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
				});
			});

			test.describe(`${vehicleType.toUpperCase()} provisional ADR availability`, () => {
				test.use({ scenario: { vehicleType, type: types[0], provisional: true } });
				test('offers ADR tests and both retests on provisional records', async ({ page, vehicleRecord }) => {
					const pages = new PageFactory(page);
					for (const type of types) await selectAdrTest(pages, vehicleRecord, type);
				});
			});

			test.describe(`${vehicleType.toUpperCase()} non-ADR availability`, () => {
				test.use({ scenario: { vehicleType, type: types[0], adr: false } });
				test('hides ADR tests and retests on non-ADR records', async ({ page, vehicleRecord }) => {
					const pages = new PageFactory(page);
					await openTechnicalRecord(pages, vehicleRecord);
					await pages.viewTechnicalRecordPage.testRecordsSection.open();
					await pages.viewTechnicalRecordPage.createTestButton.click();
					await pages.chooseTestTypePage.select(['Technical test']);
					await expect(page.getByRole('button', { name: /^ADR(?:\s*\u203a)?$/ })).toBeHidden();
					await pages.chooseTestTypePage.select(['Retest']);
					await expect(page.getByRole('button', { name: /^ADR retest(?:\s*\u203a)?$/ })).toBeHidden();
				});
			});
		}
	}
);
