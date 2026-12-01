import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { DeskBasedApprovalTestBuilder } from '../../builders/desk-based-approval-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	startContingencyTest,
	startTestAmendment,
	submitContingencyTest,
	submitTestResult,
	verifyContingencyTest,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { fillDeskBasedTest, verifyDeskBasedTest } from '../../workflows/test-result/desk-based-test.workflow';

const approvals = {
	psv: { id: '426', name: 'IVA17 Appeal', taxonomy: ['DBA', 'Appeal', 'IVA17 Appeal'] },
	hgv: {
		id: '420',
		name: 'Mutual Recognition Cat E Statutory',
		taxonomy: ['DBA', 'IVA', 'Mutual Recognition Cat E Statutory'],
	},
	trl: { id: '414', name: 'IVA17 Appeal', taxonomy: ['DBA', 'Appeal', 'IVA17 Appeal'] },
	dda: {
		id: '407',
		name: 'DDA TA SCHEDULE 1, 2 OR 3',
		taxonomy: ['DBA', 'DDA', 'DDA Schedule 1, 2 or 3 without inspection', 'DDA TA SCHEDULE 1, 2 OR 3'],
	},
};

type Approval = keyof typeof approvals;

const test = apiTest.extend<{
	approvalType: Approval;
	approval: { record: CreatedTechnicalRecord; builder: DeskBasedApprovalTestBuilder };
}>({
	approvalType: ['psv', { option: true }],
	approval: async ({ approvalType, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			approvalType === 'hgv'
				? new HgvBuilder().testable().withVrm().build()
				: approvalType === 'trl'
					? new TrlBuilder().testable().withTrailerId().build()
					: new PsvBuilder().provisional().testable().withVrm().build();
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({ record, builder: new DeskBasedApprovalTestBuilder(vehicle, record, visit, approvals[approvalType]) });
	},
});

async function selectApproval(pages: PageFactory, record: CreatedTechnicalRecord, approvalType: Approval) {
	await startContingencyTest(pages, record, approvals[approvalType].taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === approvals[approvalType].id);
	const form = pages.createTestResultPage;
	for (const section of [
		form.defects,
		form.customDefects,
		form.requiredStandards,
		form.seatbelts,
		form.weights,
		form.emissions,
		form.reasonForCreation,
	]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.abandonButton.locator).toBeHidden();
	await form.vehicle.open();
	for (const field of ['odometerReading', 'odometerReadingUnits'] as const) {
		await expect(form.vehicle.fields[field].locator).toBeVisible({ visible: approvalType !== 'trl' });
	}
	await form.test.open();
	await expect(form.test.fields.certificateNumber.locator).toBeVisible();
	for (const field of [
		'contingencyTestNumber',
		'testResult',
		'prohibitionIssued',
		'testTypeStartTimestamp',
		'testTypeEndTimestamp',
		'testExpiryDate',
		'testAnniversaryDate',
	] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
}

async function verifyApproval(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	await verifyDeskBasedTest(pages, expected, saved);
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(actual.certificateNumber ?? null).toBe(type.certificateNumber ?? null);
	await expect(pages.viewTestResultPage.value('certificateNumber')).toHaveText(type.certificateNumber ?? '');
	for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
		expect(actual[field] ?? null).toBeNull();
		await expect(pages.viewTestResultPage.value(field)).toBeHidden();
	}
	expect(actual.reasonForAbandoning ?? null).toBeNull();
	expect(actual.additionalCommentsForAbandon ?? null).toBeNull();
	expect(saved.odometerReading ?? null).toBe(expected.odometerReading ?? null);
	expect(saved.odometerReadingUnits ?? null).toBe(expected.odometerReadingUnits ?? null);
}

test.describe(
	'Desk-based group 3 approvals and appeals',
	{ tag: ['@regression', '@test-result', '@desk-based', '@desk-based-group-3'] },
	() => {
		test.setTimeout(75_000);

		for (const approvalType of ['psv', 'hgv', 'trl', 'dda'] as const) {
			test.describe(`${approvalType.toUpperCase()} ${approvals[approvalType].name}`, () => {
				test.use({ approvalType });
				test(approvalType === 'dda'
					? 'creates a provisional PSV DDA PASS without optional odometer details'
					: 'creates a PASS with an alphanumeric certificate and automatic timestamps', async ({
					page,
					approval,
					testResultsApi,
				}) => {
					if (approvalType === 'dda') approval.builder.withoutOptionalOdometer();
					const expected = approval.builder.build();
					const pages = new PageFactory(page);
					const startedAt = Date.now();
					await selectApproval(pages, approval.record, approvalType);
					await fillDeskBasedTest(pages, expected, { certificateNumber: expected.testTypes[0].certificateNumber });
					await submitContingencyTest(pages, 'POST');
					await verifySavedContingencyTest(pages, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved approval URL must contain the test result ID.');
					const saved = await testResultsApi.get(approval.record.systemNumber, id);
					expect(Date.parse(saved.testStartTimestamp)).toBeGreaterThanOrEqual(startedAt);
					expect(Date.parse(saved.testEndTimestamp)).toBeLessThanOrEqual(Date.now());
					await verifyApproval(pages, expected, saved);
				});
			});
		}

		for (const approvalType of ['psv', 'hgv', 'trl'] as const) {
			test.describe(`${approvalType.toUpperCase()} approval amendments`, () => {
				test.use({ approvalType });
				test('amends PASS to FAIL to PASS, preserving both historical decisions', async ({
					page,
					approval,
					testResultsApi,
				}) => {
					const original = await testResultsApi.create(approval.builder.build());
					const versions = [original];
					const pages = new PageFactory(page);
					for (const result of [TestResults.FAIL, TestResults.PASS]) {
						if (result === TestResults.FAIL) approval.builder.fail();
						else approval.builder.pass();
						const expected = approval.builder
							.withReason(`Correct approval decision to ${result.toUpperCase()}`)
							.withNotes(`Approval documents reviewed for ${result.toUpperCase()}`)
							.build();
						await openTechnicalRecord(pages, approval.record);
						await viewContingencyTest(pages, approvals[approvalType].name);
						await startTestAmendment(pages);
						await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
						await pages.amendTestResultPage.test.fill({
							testResult: result,
							certificateNumber: expected.testTypes[0].certificateNumber,
						});
						for (const field of ['testExpiryDate', 'testAnniversaryDate', 'prohibitionIssued'] as const) {
							await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
						}
						await expect(pages.amendTestResultPage.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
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
								...versions.toReversed().map((version) => version.reasonForCreation ?? ''),
							]);
							await verifyApproval(pages, expected, saved);
						}
						expect(saved.testHistory).toHaveLength(versions.length);
						for (const version of versions) {
							const historical = saved.testHistory?.find((item) => item.createdAt === version.createdAt);
							if (!historical) throw new Error('Every prior approval decision must be retained in history.');
							expect(historical.testTypes).toEqual(version.testTypes);
						}
						const historical = saved.testHistory?.find((item) => item.createdAt === original.createdAt);
						if (!historical) throw new Error('The original approval must be retained.');
						await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
						await expect(pages.viewTestResultPage.result).toHaveText(/^pass$/i);
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, original, []);
						await verifyApproval(pages, original, historical);
						versions.push(saved);
					}
				});
			});
		}

		test.describe('Trailer approval cancellation', () => {
			test.use({ approvalType: 'trl' });
			test('cancels a submitted appeal while preserving its certificate and original PASS', async ({
				page,
				approval,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(approval.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, approval.record);
				await viewContingencyTest(pages, approvals.trl.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'IVA appeal submitted against the wrong trailer';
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
				expect(saved.testHistory?.[0].testTypes).toEqual(original.testTypes);
				await verifyApproval(pages, original, saved);
			});
		});

		for (const certificate of ['', 'DBA-123!']) {
			test(certificate
				? 'rejects a non-alphanumeric certificate'
				: 'requires a certificate when creating an approval', async ({ page, approval, approvalType }) => {
				const expected = approval.builder.build();
				const pages = new PageFactory(page);
				await selectApproval(pages, approval.record, approvalType);
				await fillDeskBasedTest(pages, expected, { certificateNumber: expected.testTypes[0].certificateNumber });
				await pages.createTestResultPage.test.fill({ certificateNumber: certificate });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText(
					certificate ? 'Certificate number must be alphanumeric' : 'Certificate number is required'
				);
			});
		}

		test.describe('HGV EU category validation', () => {
			test.use({ approvalType: 'hgv' });
			test('requires an EU category without requiring hidden contingency or expiry fields', async ({
				page,
				approval,
				approvalType,
			}) => {
				const expected = approval.builder.build();
				const pages = new PageFactory(page);
				await selectApproval(pages, approval.record, approvalType);
				await fillDeskBasedTest(pages, expected, { certificateNumber: expected.testTypes[0].certificateNumber });
				await pages.createTestResultPage.vehicle.fill({ euVehicleCategory: 'null' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('EU Vehicle Category is required');
				await expect(pages.createTestResultPage.errorSummary).not.toContainText('Contingency Test Number');
				await expect(pages.createTestResultPage.errorSummary).not.toContainText('Expiry');
			});
		});
	}
);
