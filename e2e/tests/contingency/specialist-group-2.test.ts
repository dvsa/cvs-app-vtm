import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { CoifTestBuilder } from '../../builders/coif-test.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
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
import { addCustomDefect } from '../../workflows/test-result/custom-defects/add-custom-defect.workflow';
import { removeCustomDefect } from '../../workflows/test-result/custom-defects/remove-custom-defect.workflow';

interface CoifType {
	id: string;
	name: string;
	taxonomy: string[];
}

const types = {
	inspection: { id: '142', name: 'COIF with annual test', taxonomy: ['COIF', 'With annual test'] },
	seatbelt: {
		id: '146',
		name: 'Seatbelt installation check COIF with annual test',
		taxonomy: ['COIF', 'Seatbelt installation check', 'with annual test'],
	},
	retest: {
		id: '175',
		name: 'COIF retest with annual test',
		taxonomy: ['Retest', 'COIF', 'with annual test'],
	},
	seatbeltRetest: {
		id: '177',
		name: 'Seatbelt installation check COIF retest with annual test',
		taxonomy: ['Retest', 'COIF', 'Seatbelt installation check with annual test'],
	},
} satisfies Record<string, CoifType>;

const test = apiTest.extend<{
	coifType: CoifType;
	coif: { record: CreatedTechnicalRecord; builder: CoifTestBuilder };
}>({
	coifType: [types.inspection, { option: true }],
	coif: async ({ coifType, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle = new PsvBuilder()
			.testable()
			.withVrm()
			.build({ techRecord_statusCode: coifType.id === types.inspection.id ? 'provisional' : 'current' });
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({ record, builder: new CoifTestBuilder(vehicle, record, visit, coifType) });
	},
});

function displayDate(value: string): string {
	const [year, month, day] = value.slice(0, 10).split('-');
	return `${day}/${month}/${year}`;
}

async function fillCoif(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	for (const defect of type.customDefects ?? []) await addCustomDefect(pages, defect);
	await fillContingencyTest(pages, expected, {
		secondaryCertificateNumber: type.secondaryCertificateNumber,
		prohibitionIssued: type.prohibitionIssued,
		testResult: type.testResult === TestResults.ABANDONED ? TestResults.PASS : type.testResult,
	});
}

async function verifyCoif(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(saved).toMatchObject({
		systemNumber: expected.systemNumber,
		vin: expected.vin,
		vehicleType: 'psv',
		countryOfRegistration: expected.countryOfRegistration,
		odometerReading: expected.odometerReading,
		odometerReadingUnits: expected.odometerReadingUnits,
		contingencyTestNumber: expected.contingencyTestNumber,
	});
	expect(actual).toMatchObject({
		testTypeId: type.testTypeId,
		testResult: type.testResult,
		prohibitionIssued: type.prohibitionIssued,
		testTypeStartTimestamp: type.testTypeStartTimestamp,
		testTypeEndTimestamp: type.testTypeEndTimestamp,
		seatbeltInstallationCheckDate: type.seatbeltInstallationCheckDate,
		additionalNotesRecorded: type.additionalNotesRecorded,
	});
	expect(actual.customDefects ?? []).toEqual(type.customDefects ?? []);
	if (type.testResult === TestResults.ABANDONED) {
		expect(actual.reasonForAbandoning).toBe(type.reasonForAbandoning);
		expect(actual.additionalCommentsForAbandon).toBe(type.additionalCommentsForAbandon);
	}
	const view = pages.viewTestResultPage;
	await expect(view.odometerReading).toHaveText(`${expected.odometerReading?.toLocaleString('en-GB')} km`);
	await expect(view.value('seatbeltInstallationCheckDate')).toHaveText(
		type.seatbeltInstallationCheckDate ? 'Yes' : 'No'
	);
	if (type.seatbeltInstallationCheckDate) {
		expect(actual.numberOfSeatbeltsFitted).toBe(type.numberOfSeatbeltsFitted);
		expect(actual.lastSeatbeltInstallationCheckDate?.slice(0, 10)).toBe(
			type.lastSeatbeltInstallationCheckDate?.slice(0, 10)
		);
		await expect(view.value('numberOfSeatbeltsFitted')).toHaveText(String(type.numberOfSeatbeltsFitted));
		await expect(view.value('lastSeatbeltInstallationCheckDate')).toHaveText(
			displayDate(type.lastSeatbeltInstallationCheckDate ?? '')
		);
	}
	if (type.testResult === TestResults.PASS) {
		expect(actual.secondaryCertificateNumber).toBe(type.secondaryCertificateNumber);
		await expect(view.value('secondaryCertificateNumber')).toHaveText(type.secondaryCertificateNumber ?? '');
	} else {
		await expect(view.value('secondaryCertificateNumber')).toBeHidden();
	}
	await expect(view.customDefects.defectRows).toHaveCount(type.customDefects?.length ?? 0);
	for (const [index, defect] of (type.customDefects ?? []).entries()) {
		const row = view.customDefects.defectRows.nth(index);
		await expect(row).toContainText(defect.referenceNumber ?? '');
		await expect(row).toContainText(defect.defectName ?? '');
		await expect(row).toContainText(defect.defectNotes ?? '');
	}
	for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
		if (!type[field]) continue;
		expect(actual[field]?.slice(0, 10)).toBe(type[field]?.slice(0, 10));
		await expect(view.value(field)).toHaveText(displayDate(type[field]));
	}
}

test.describe(
	'Specialist group 2 COIF with annual contingency tests',
	{ tag: ['@regression', '@test-result', '@contingency', '@specialist-group-2'] },
	() => {
		test.setTimeout(75_000);

		const creations = [
			{ type: types.inspection, result: TestResults.PASS },
			{ type: types.seatbelt, result: TestResults.FAIL },
			{ type: types.retest, result: TestResults.PRS },
			{ type: types.seatbeltRetest, result: TestResults.ABANDONED },
		];
		for (const { type, result } of creations) {
			test.describe(type.name, () => {
				test.use({ coifType: type });
				test(`creates a ${result.toUpperCase()} PSV contingency test`, async ({ page, coif, testResultsApi }) => {
					if (result === TestResults.FAIL) coif.builder.fail().withProhibition();
					if (result === TestResults.PRS) coif.builder.prs().withSeatbeltCheck(false);
					if (result === TestResults.ABANDONED) coif.builder.abandoned();
					const expected = coif.builder.build();
					const pages = new PageFactory(page);
					await startContingencyTest(pages, coif.record, ['Specialist test', ...type.taxonomy]);
					await expect(page).toHaveURL((url) => url.searchParams.get('testType') === type.id);
					const form = pages.createTestResultPage;
					await expect(form.seatbelts.locator).toBeVisible();
					await expect(form.customDefects.locator).toBeVisible();
					await expect(form.defects.locator).toBeHidden();
					await expect(form.requiredStandards.locator).toBeHidden();
					await fillCoif(pages, expected);
					await expect(form.test.fields.certificateNumber.locator).toBeHidden();
					await expect(form.test.fields.testExpiryDate.locator).toBeHidden();
					await expect(form.test.fields.secondaryCertificateNumber.locator).toBeVisible({
						visible: result === TestResults.PASS || result === TestResults.ABANDONED,
					});
					if (result === TestResults.ABANDONED) await abandonContingencyTest(pages, expected);
					else await submitContingencyTest(pages, 'POST');
					await verifySavedContingencyTest(pages, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved COIF test URL must contain the test result ID.');
					await verifyCoif(pages, expected, await testResultsApi.get(coif.record.systemNumber, id));
				});
			});
		}

		for (const result of [TestResults.FAIL, TestResults.PASS]) {
			test(`amends ${result === TestResults.FAIL ? 'PASS to FAIL by adding' : 'FAIL to PASS by removing'} a custom defect and preserves history`, async ({
				page,
				coif,
				testResultsApi,
			}) => {
				if (result === TestResults.PASS) coif.builder.fail();
				const original = await testResultsApi.create(coif.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, coif.record);
				await viewContingencyTest(pages, types.inspection.name);
				await startTestAmendment(pages);
				if (result === TestResults.FAIL) {
					coif.builder.fail().withProhibition();
					for (const defect of coif.builder.build().testTypes[0].customDefects ?? []) {
						await addCustomDefect(pages, defect);
					}
				} else {
					await removeCustomDefect(pages, 0);
					coif.builder.pass().withValidityDates();
				}
				coif.builder.withReason('Correct COIF inspection outcome').withNotes('COIF outcome corrected after review');
				const expected = coif.builder.build();
				const type = expected.testTypes[0];
				await pages.amendTestResultPage.test.fill({
					testResult: type.testResult,
					prohibitionIssued: type.prohibitionIssued,
					secondaryCertificateNumber: type.secondaryCertificateNumber,
					testExpiryDate: type.testExpiryDate,
					testAnniversaryDate: type.testAnniversaryDate,
				});
				await pages.amendTestResultPage.notes.fill({ additionalNotesRecorded: type.additionalNotesRecorded });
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
					await verifyCoif(pages, expected, saved);
				}
				expect(saved.testHistory).toHaveLength(1);
				const historical = saved.testHistory?.[0];
				if (!historical) throw new Error('The original COIF test must be retained in history.');
				expect(historical.testTypes[0].testResult).toBe(original.testTypes[0].testResult);
				expect(historical.testTypes[0].customDefects).toEqual(original.testTypes[0].customDefects);
				await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
				await expect(pages.viewTestResultPage.result).toHaveText(
					new RegExp(original.testTypes[0].testResult ?? '', 'i')
				);
				await pages.viewTestResultPage.accordions.open();
				await verifyContingencyTest(pages, original, []);
				await verifyCoif(pages, original, historical);
			});
		}

		test('cancels a submitted COIF test and retains its original history', async ({ page, coif, testResultsApi }) => {
			const original = await testResultsApi.create(coif.builder.build());
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, coif.record);
			await viewContingencyTest(pages, types.inspection.name);
			await pages.viewTestResultPage.cancelTestButton.click();
			const reason = 'COIF inspection submitted against the wrong vehicle';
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
		});

		test('requires a secondary COIF certificate for PASS', async ({ page, coif }) => {
			const pages = new PageFactory(page);
			await startContingencyTest(pages, coif.record, ['Specialist test', ...types.inspection.taxonomy]);
			await fillCoif(pages, coif.builder.build());
			await pages.createTestResultPage.test.fill({ secondaryCertificateNumber: '' });
			await pages.createTestResultPage.reviewButton.click();
			await expect(pages.createTestResultPage.errorSummary).toContainText('Secondary Certificate number is required');
		});

		test('requires complete custom defects and prevents PASS when defects are present', async ({ page, coif }) => {
			const pages = new PageFactory(page);
			await startContingencyTest(pages, coif.record, ['Specialist test', ...types.inspection.taxonomy]);
			await fillCoif(pages, coif.builder.build());
			await addCustomDefect(pages, { referenceNumber: '', defectName: '', defectNotes: '' });
			await pages.createTestResultPage.reviewButton.click();
			for (const field of ['Reference Number', 'Defect Name', 'Defect Notes']) {
				await expect(pages.createTestResultPage.errorSummary).toContainText(`${field} is required`);
			}
			await expect(pages.createTestResultPage.errorSummary).toContainText('Cannot pass test when defects are present');
		});

		test('does not offer seatbelt COIF inspections or retests on provisional PSV records', async ({ page, coif }) => {
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, coif.record);
			await pages.viewTechnicalRecordPage.testRecordsSection.open();
			await pages.viewTechnicalRecordPage.createTestButton.click();
			for (const retest of [false, true]) {
				await pages.chooseTestTypePage.select(['Specialist test', ...(retest ? ['Retest'] : []), 'COIF']);
				await expect(page.getByRole('button', { name: /^with annual test(?:\s*\u203a)?$/i })).toBeVisible();
				await expect(
					page.getByRole('button', { name: /^Seatbelt installation check(?: with annual test)?(?:\s*\u203a)?$/ })
				).toHaveCount(0);
			}
		});
	}
);
