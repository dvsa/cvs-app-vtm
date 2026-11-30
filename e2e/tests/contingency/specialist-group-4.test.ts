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
	verifySeatbeltCheck,
} from '../../workflows/test-result/custom-defects/custom-defect-test.workflow';
import { removeCustomDefect } from '../../workflows/test-result/custom-defects/remove-custom-defect.workflow';

const inspection = {
	id: '147',
	name: 'Seatbelt installation check COIF without annual test',
	taxonomy: ['Specialist test', 'COIF', 'Seatbelt installation check', 'without annual test'],
};

const test = apiTest.extend<{
	recordStatus: 'current' | 'provisional';
	coif: { record: CreatedTechnicalRecord; builder: CoifTestBuilder };
}>({
	recordStatus: ['current', { option: true }],
	coif: async ({ recordStatus, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle = new PsvBuilder().testable().withVrm().build({ techRecord_statusCode: recordStatus });
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new CoifTestBuilder(vehicle, record, visit, inspection)
				.withReason('Specialist group 4 contingency regression')
				.withNotes('Seatbelt installation COIF without annual test'),
		});
	},
});

async function verifyGroup4(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	await verifyCustomDefectTest(pages, expected, saved);
	await verifySeatbeltCheck(pages, expected, saved);
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	const view = pages.viewTestResultPage;
	await expect(view.seatbelts.locator).toBeVisible();
	for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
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
	'Specialist group 4 seatbelt COIF without annual contingency tests',
	{ tag: ['@regression', '@test-result', '@contingency', '@specialist-group-4'] },
	() => {
		test.setTimeout(75_000);

		for (const result of [TestResults.PASS, TestResults.FAIL, TestResults.PRS, TestResults.ABANDONED]) {
			test(`creates a ${result.toUpperCase()} PSV contingency test`, async ({ page, coif, testResultsApi }) => {
				if (result === TestResults.FAIL) coif.builder.fail().withProhibition();
				if (result === TestResults.PRS) coif.builder.prs().withSeatbeltCheck(false);
				if (result === TestResults.ABANDONED) coif.builder.abandoned();
				const expected = coif.builder.build();
				const pages = new PageFactory(page);
				await startContingencyTest(pages, coif.record, inspection.taxonomy);
				await expect(page).toHaveURL((url) => url.searchParams.get('testType') === inspection.id);
				const form = pages.createTestResultPage;
				await expect(form.seatbelts.locator).toBeVisible();
				await expect(form.customDefects.locator).toBeVisible();
				for (const section of [form.defects, form.requiredStandards, form.weights]) {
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
				if (!id) throw new Error('Saved seatbelt COIF test URL must contain the test result ID.');
				await verifyGroup4(pages, expected, await testResultsApi.get(coif.record.systemNumber, id));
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
				await viewContingencyTest(pages, inspection.name);
				await startTestAmendment(pages);
				await expect(pages.amendTestResultPage.seatbelts.locator).toBeVisible();
				for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
					await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
				}
				if (result === TestResults.FAIL) {
					coif.builder.fail().withProhibition();
					for (const defect of coif.builder.build().testTypes[0].customDefects ?? []) {
						await addCustomDefect(pages, defect);
					}
				} else {
					await removeCustomDefect(pages, 0);
					coif.builder.pass();
				}
				coif.builder
					.withReason('Correct seatbelt COIF inspection outcome')
					.withNotes('Seatbelt COIF outcome corrected after review');
				const expected = coif.builder.build();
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
					await verifyGroup4(pages, expected, saved);
				}
				expect(saved.testHistory).toHaveLength(1);
				const historical = saved.testHistory?.[0];
				if (!historical) throw new Error('The original seatbelt COIF test must be retained in history.');
				expect(historical.testTypes[0].testResult).toBe(original.testTypes[0].testResult);
				expect(historical.testTypes[0].customDefects).toEqual(original.testTypes[0].customDefects);
				await pages.viewTestResultPage.historyRows.nth(1).getByRole('link', { name: 'View', exact: true }).click();
				await expect(pages.viewTestResultPage.result).toHaveText(
					new RegExp(original.testTypes[0].testResult ?? '', 'i')
				);
				await pages.viewTestResultPage.accordions.open();
				await verifyContingencyTest(pages, original, []);
				await verifyGroup4(pages, original, historical);
			});
		}

		test('cancels a submitted seatbelt COIF test and retains its original history', async ({
			page,
			coif,
			testResultsApi,
		}) => {
			const original = await testResultsApi.create(coif.builder.build());
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, coif.record);
			await viewContingencyTest(pages, inspection.name);
			await pages.viewTestResultPage.cancelTestButton.click();
			const reason = 'Seatbelt COIF inspection submitted against the wrong vehicle';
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
			const historical = saved.testHistory?.[0];
			if (!historical) throw new Error('The original seatbelt COIF test must be retained in history.');
			expect(historical.testTypes[0].testResult).toBe(TestResults.PASS);
			expect(historical.testTypes[0].secondaryCertificateNumber).toBe(original.testTypes[0].secondaryCertificateNumber);
			await verifySeatbeltCheck(pages, original, historical);
		});

		test('requires a secondary certificate and whether the seatbelt check was carried out', async ({ page, coif }) => {
			const pages = new PageFactory(page);
			await startContingencyTest(pages, coif.record, inspection.taxonomy);
			await fillCustomDefectTest(pages, coif.builder.withSeatbeltCheck(null).build());
			await pages.createTestResultPage.test.fill({ secondaryCertificateNumber: '' });
			await pages.createTestResultPage.reviewButton.click();
			await expect(pages.createTestResultPage.errorSummary).toContainText('Secondary certificate number is required');
			await expect(pages.createTestResultPage.errorSummary).toContainText('Carried out during test is required');
		});

		test('requires the seatbelt count and installation date when the check was carried out', async ({ page, coif }) => {
			const pages = new PageFactory(page);
			await startContingencyTest(pages, coif.record, inspection.taxonomy);
			await fillCustomDefectTest(pages, coif.builder.withSeatbeltCheck(null).build());
			await pages.createTestResultPage.seatbelts.fill({ seatbeltInstallationCheckDate: true });
			await pages.createTestResultPage.reviewButton.click();
			for (const field of ['Number of seatbelts fitted', 'Most recent installation check']) {
				await expect(pages.createTestResultPage.errorSummary).toContainText(`${field} is required`);
			}
		});

		test.describe('Provisional PSV eligibility', () => {
			test.use({ recordStatus: 'provisional' });
			test('does not offer seatbelt installation COIF without an annual test', async ({ page, coif }) => {
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, coif.record);
				await pages.viewTechnicalRecordPage.testRecordsSection.open();
				await pages.viewTechnicalRecordPage.createTestButton.click();
				await pages.chooseTestTypePage.select(['Specialist test', 'COIF']);
				await expect(page.getByRole('button', { name: /^Without annual test(?:\s*\u203a)?$/ })).toBeVisible();
				await expect(page.getByRole('button', { name: /^Seatbelt installation check(?:\s*\u203a)?$/ })).toHaveCount(0);
			});
		});
	}
);
