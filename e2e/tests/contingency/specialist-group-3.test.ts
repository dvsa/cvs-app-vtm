import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord, RecordStatus } from '../../api/technical-records.api';
import { CoifTestBuilder } from '../../builders/coif-test.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	abandonContingencyTest,
	startContingencyTest,
	startTestAmendment,
	submitContingencyTest,
	submitTestResult,
	verifyContingencyTest,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { addCustomDefect } from '../../workflows/test-result/custom-defects/add-custom-defect.workflow';
import {
	fillCustomDefectTest,
	verifyCustomDefectTest,
} from '../../workflows/test-result/custom-defects/custom-defect-test.workflow';
import { removeCustomDefect } from '../../workflows/test-result/custom-defects/remove-custom-defect.workflow';

interface SpecialistType {
	id: string;
	name: string;
	taxonomy: string[];
	status: RecordStatus;
}

const types = {
	coif: {
		id: '143',
		name: 'COIF without annual test',
		taxonomy: ['COIF', 'Without annual test'],
		status: 'provisional',
	},
	busDirective: {
		id: '144',
		name: 'Type approved to bus directive COIF',
		taxonomy: ['COIF', 'Type approved to bus directive'],
		status: 'current',
	},
	annex7: {
		id: '148',
		name: 'Annex 7 COIF',
		taxonomy: ['COIF', 'Annex 7'],
		status: 'current',
	},
	dda: {
		id: '151',
		name: 'DDA Schedule 1 + 2 or 3',
		taxonomy: ['DDA', 'Schedule 1 + 2 or 3'],
		status: 'current',
	},
	coifRetest: {
		id: '176',
		name: 'COIF retest without annual test',
		taxonomy: ['Retest', 'COIF', 'without annual test'],
		status: 'provisional',
	},
	tiltRetest: {
		id: '179',
		name: 'TILT COIF retest',
		taxonomy: ['Retest', 'COIF', 'TILT'],
		status: 'current',
	},
	ddaRetest: {
		id: '181',
		name: 'DDA Schedule 1, 2 or 3 retest',
		taxonomy: ['Retest', 'DDA', 'Schedule 1, 2 or 3'],
		status: 'current',
	},
} satisfies Record<string, SpecialistType>;

const test = apiTest.extend<{
	specialistType: SpecialistType;
	specialist: { record: CreatedTechnicalRecord; builder: CoifTestBuilder };
}>({
	specialistType: [types.coif, { option: true }],
	specialist: async ({ specialistType, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle = new PsvBuilder().testable().withVrm().build({ techRecord_statusCode: specialistType.status });
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new CoifTestBuilder(vehicle, record, visit, specialistType)
				.withSeatbeltCheck(null)
				.withReason('Specialist group 3 contingency regression')
				.withNotes('COIF and DDA inspection without annual test'),
		});
	},
});

async function verifyGroup3(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	await verifyCustomDefectTest(pages, expected, saved);
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	const view = pages.viewTestResultPage;
	await expect(view.seatbelts.locator).toBeHidden();
	for (const field of [
		'seatbeltInstallationCheckDate',
		'numberOfSeatbeltsFitted',
		'lastSeatbeltInstallationCheckDate',
		'testExpiryDate',
		'testAnniversaryDate',
	] as const) {
		expect(actual[field] ?? null).toBeNull();
		await expect(view.value(field)).toBeHidden();
	}
	if (type.testResult === TestResults.PASS || type.testResult === TestResults.ABANDONED) {
		expect(actual.secondaryCertificateNumber).toBe(type.secondaryCertificateNumber);
		await expect(view.value('secondaryCertificateNumber')).toHaveText(type.secondaryCertificateNumber ?? '');
	} else {
		expect(actual.secondaryCertificateNumber ?? null).toBeNull();
		await expect(view.value('secondaryCertificateNumber')).toBeHidden();
	}
}

test.describe(
	'Specialist group 3 COIF and DDA contingency tests',
	{ tag: ['@regression', '@test-result', '@contingency', '@specialist-group-3'] },
	() => {
		test.setTimeout(75_000);

		const creations = [
			{ type: types.coif, result: TestResults.PASS },
			{ type: types.busDirective, result: TestResults.FAIL },
			{ type: types.ddaRetest, result: TestResults.PRS },
			{ type: types.tiltRetest, result: TestResults.ABANDONED },
		];
		for (const { type, result } of creations) {
			test.describe(type.name, () => {
				test.use({ specialistType: type });
				test(`creates a ${result.toUpperCase()} PSV contingency test`, async ({ page, specialist, testResultsApi }) => {
					if (result === TestResults.FAIL) specialist.builder.fail().withProhibition();
					if (result === TestResults.PRS) specialist.builder.prs();
					if (result === TestResults.ABANDONED) specialist.builder.abandoned();
					const expected = specialist.builder.build();
					const pages = new PageFactory(page);
					await startContingencyTest(pages, specialist.record, ['Specialist test', ...type.taxonomy]);
					await expect(page).toHaveURL((url) => url.searchParams.get('testType') === type.id);
					const form = pages.createTestResultPage;
					await expect(form.customDefects.locator).toBeVisible();
					for (const section of [form.seatbelts, form.defects, form.requiredStandards, form.weights]) {
						await expect(section.locator).toBeHidden();
					}
					await fillCustomDefectTest(pages, expected);
					for (const field of ['certificateNumber', 'testExpiryDate', 'testAnniversaryDate'] as const) {
						await expect(form.test.fields[field].locator).toBeHidden();
					}
					await expect(form.test.fields.secondaryCertificateNumber.locator).toBeVisible({
						visible: result === TestResults.PASS || result === TestResults.ABANDONED,
					});
					if (result === TestResults.ABANDONED) await abandonContingencyTest(pages, expected);
					else await submitContingencyTest(pages, 'POST');
					await verifySavedContingencyTest(pages, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved specialist test URL must contain the test result ID.');
					await verifyGroup3(pages, expected, await testResultsApi.get(specialist.record.systemNumber, id));
				});
			});
		}

		for (const { type, result } of [
			{ type: types.annex7, result: TestResults.FAIL },
			{ type: types.dda, result: TestResults.PASS },
		]) {
			test.describe(`${type.name} amendment`, () => {
				test.use({ specialistType: type });
				test(`amends ${result === TestResults.FAIL ? 'PASS to FAIL by adding' : 'FAIL to PASS by removing'} a custom defect and preserves history`, async ({
					page,
					specialist,
					testResultsApi,
				}) => {
					if (result === TestResults.PASS) specialist.builder.fail();
					const original = await testResultsApi.create(specialist.builder.build());
					const pages = new PageFactory(page);
					await openTechnicalRecord(pages, specialist.record);
					await viewContingencyTest(pages, type.name);
					await startTestAmendment(pages);
					await expect(pages.amendTestResultPage.seatbelts.locator).toBeHidden();
					for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
						await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
					}
					if (result === TestResults.FAIL) {
						specialist.builder.fail().withProhibition();
						for (const defect of specialist.builder.build().testTypes[0].customDefects ?? []) {
							await addCustomDefect(pages, defect);
						}
					} else {
						await removeCustomDefect(pages, 0);
						specialist.builder.pass();
					}
					specialist.builder
						.withReason('Correct specialist inspection outcome')
						.withNotes('COIF or DDA outcome corrected after review');
					const expected = specialist.builder.build();
					await pages.amendTestResultPage.test.fill({
						testResult: expected.testTypes[0].testResult,
						prohibitionIssued: expected.testTypes[0].prohibitionIssued,
						secondaryCertificateNumber: expected.testTypes[0].secondaryCertificateNumber,
					});
					await pages.amendTestResultPage.notes.fill({
						additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded,
					});
					await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
					await submitContingencyTest(pages, 'PUT');
					const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
					for (const reload of [false, true]) {
						if (reload) await page.reload();
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, expected, [
							expected.reasonForCreation ?? '',
							original.reasonForCreation ?? '',
						]);
						await verifyGroup3(pages, expected, saved);
					}
					expect(saved.testHistory).toHaveLength(1);
					const historical = saved.testHistory?.[0];
					if (!historical) throw new Error('The original specialist test must be retained in history.');
					expect(historical.testTypes[0].testResult).toBe(original.testTypes[0].testResult);
					expect(historical.testTypes[0].customDefects).toEqual(original.testTypes[0].customDefects);
					await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
					await expect(pages.viewTestResultPage.result).toHaveText(
						new RegExp(original.testTypes[0].testResult ?? '', 'i')
					);
					await pages.viewTestResultPage.accordions.open();
					await verifyContingencyTest(pages, original, []);
					await verifyGroup3(pages, original, historical);
				});
			});
		}

		test.describe('COIF retest cancellation', () => {
			test.use({ specialistType: types.coifRetest });
			test('cancels a submitted test and retains its original history', async ({
				page,
				specialist,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(specialist.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, specialist.record);
				await viewContingencyTest(pages, types.coifRetest.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'COIF retest submitted against the wrong vehicle';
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
				expect(saved.testHistory?.[0].testTypes[0].testResult).toBe(TestResults.PASS);
				expect(saved.testHistory?.[0].testTypes[0].secondaryCertificateNumber).toBe(
					original.testTypes[0].secondaryCertificateNumber
				);
			});
		});

		test('requires a secondary certificate for PASS', async ({ page, specialist }) => {
			const pages = new PageFactory(page);
			await startContingencyTest(pages, specialist.record, ['Specialist test', ...types.coif.taxonomy]);
			await fillCustomDefectTest(pages, specialist.builder.build());
			await pages.createTestResultPage.test.fill({ secondaryCertificateNumber: '' });
			await pages.createTestResultPage.reviewButton.click();
			await expect(pages.createTestResultPage.errorSummary).toContainText('Secondary certificate number is required');
		});

		test.describe('DDA custom-defect validation', () => {
			test.use({ specialistType: types.dda });
			test('requires complete custom defects and prevents PASS when defects are present', async ({
				page,
				specialist,
			}) => {
				const pages = new PageFactory(page);
				await startContingencyTest(pages, specialist.record, ['Specialist test', ...types.dda.taxonomy]);
				await fillCustomDefectTest(pages, specialist.builder.build());
				await addCustomDefect(pages, { referenceNumber: '', defectName: '', defectNotes: '' });
				await pages.createTestResultPage.reviewButton.click();
				for (const field of ['Reference Number', 'Defect Name', 'Defect Notes']) {
					await expect(pages.createTestResultPage.errorSummary).toContainText(`${field} is required`);
				}
				await expect(pages.createTestResultPage.errorSummary).toContainText(
					'Cannot pass test when defects are present'
				);
			});
		});

		test('only offers ordinary COIF inspections and retests from this group on provisional PSV records', async ({
			page,
			specialist,
		}) => {
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, specialist.record);
			await pages.viewTechnicalRecordPage.testRecordsSection.open();
			await pages.viewTechnicalRecordPage.createTestButton.click();
			for (const retest of [false, true]) {
				await pages.chooseTestTypePage.select(['Specialist test', ...(retest ? ['Retest'] : []), 'COIF']);
				await expect(page.getByRole('button', { name: /^without annual test(?:\s*\u203a)?$/i })).toBeVisible();
				await expect(
					page.getByRole('button', { name: /^(?:Type approved to bus directive|Annex 7|TILT)(?:\s*\u203a)?$/ })
				).toHaveCount(0);
				await expect(page.getByRole('button', { name: /^DDA(?:\s*\u203a)?$/ })).toHaveCount(0);
			}
		});
	}
);
