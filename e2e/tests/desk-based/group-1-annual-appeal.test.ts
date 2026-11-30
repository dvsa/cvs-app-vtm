import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { DeskBasedAppealTestBuilder } from '../../builders/desk-based-appeal-test.builder';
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
import { fillDeskBasedAppealTest } from '../../workflows/test-result/desk-based-appeal-test.workflow';

const appeals = {
	psv: { id: '418', name: 'VTP17 Appeal annual test' },
	hgv: { id: '417', name: 'VTG17 Appeal' },
	trl: { id: '417', name: 'VTG17 Appeal' },
};

type VehicleType = keyof typeof appeals;

const test = apiTest.extend<{
	vehicleType: VehicleType;
	appeal: { record: CreatedTechnicalRecord; builder: DeskBasedAppealTestBuilder };
}>({
	vehicleType: ['psv', { option: true }],
	appeal: async ({ vehicleType, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			vehicleType === 'psv'
				? new PsvBuilder().testable().withVrm().build()
				: vehicleType === 'hgv'
					? new HgvBuilder().testable().withVrm().build()
					: new TrlBuilder().testable().withTrailerId().build();
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({ record, builder: new DeskBasedAppealTestBuilder(vehicle, record, visit, appeals[vehicleType]) });
	},
});

async function selectAppeal(pages: PageFactory, record: CreatedTechnicalRecord, vehicleType: VehicleType) {
	await startContingencyTest(pages, record, ['DBA', 'Appeal', 'Annual', appeals[vehicleType].name]);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === appeals[vehicleType].id);
	const form = pages.createTestResultPage;
	for (const section of [form.defects, form.customDefects, form.requiredStandards, form.seatbelts, form.weights]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.reasonForCreation.locator).toBeHidden();
	await expect(form.abandonButton.locator).toBeHidden();
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: vehicleType === 'psv' });
	await expect(form.test.locator).toBeVisible({ visible: vehicleType === 'psv' });
	if (vehicleType === 'psv') await form.test.open();
	for (const field of [
		'contingencyTestNumber',
		'testResult',
		'prohibitionIssued',
		'testTypeStartTimestamp',
		'testTypeEndTimestamp',
		'testAnniversaryDate',
	] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
}

async function verifyAppeal(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(saved).toMatchObject({
		systemNumber: expected.systemNumber,
		vin: expected.vin,
		vehicleType: expected.vehicleType,
		typeOfTest: TypeOfTest.DESK_BASED,
		source: expected.source,
		countryOfRegistration: expected.countryOfRegistration,
		euVehicleCategory: expected.euVehicleCategory,
		reasonForCreation: expected.reasonForCreation,
	});
	expect(saved.contingencyTestNumber ?? null).toBeNull();
	expect(actual).toMatchObject({
		testTypeId: type.testTypeId,
		testResult: type.testResult,
		additionalNotesRecorded: type.additionalNotesRecorded,
	});
	expect(actual.prohibitionIssued ?? null).toBeNull();
	expect(actual.defects).toEqual([]);
	expect(actual.customDefects ?? []).toEqual([]);
	expect(actual.requiredStandards ?? []).toEqual([]);
	expect(Number.isFinite(Date.parse(saved.testStartTimestamp))).toBe(true);
	expect(saved.testEndTimestamp).toBe(saved.testStartTimestamp);
	expect(actual.testTypeStartTimestamp).toBe(saved.testStartTimestamp);
	expect(actual.testTypeEndTimestamp).toBe(saved.testEndTimestamp);
	const view = pages.viewTestResultPage;
	for (const field of ['testTypeStartTimestamp', 'testTypeEndTimestamp', 'prohibitionIssued'] as const) {
		await expect(view.value(field)).toBeHidden();
	}
	if (expected.vehicleType === 'psv') {
		expect(saved.odometerReading ?? null).toBe(expected.odometerReading ?? null);
		expect(saved.odometerReadingUnits ?? null).toBe(expected.odometerReadingUnits ?? null);
		expect(actual.certificateNumber).toBe(type.certificateNumber);
		await expect(view.value('certificateNumber')).toHaveText(type.certificateNumber ?? '');
		expect(actual.testExpiryDate?.slice(0, 10) ?? null).toBe(type.testExpiryDate?.slice(0, 10) ?? null);
		if (type.testAnniversaryDate) {
			expect(actual.testAnniversaryDate?.slice(0, 10)).toBe(type.testAnniversaryDate.slice(0, 10));
		} else if (type.testExpiryDate) {
			// Creation supplies only expiry; the API calculates the anniversary.
			expect(Number.isFinite(Date.parse(actual.testAnniversaryDate ?? ''))).toBe(true);
			expect(Date.parse(actual.testAnniversaryDate ?? '')).toBeLessThanOrEqual(Date.parse(type.testExpiryDate));
		} else {
			expect(actual.testAnniversaryDate ?? null).toBeNull();
		}
		for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
			const date = actual[field]?.slice(0, 10);
			if (date) {
				const [year, month, day] = date.split('-');
				await expect(view.value(field)).toHaveText(`${day}/${month}/${year}`);
			}
		}
	} else {
		expect(saved.odometerReading ?? null).toBeNull();
		expect(saved.odometerReadingUnits ?? null).toBeNull();
		for (const field of ['certificateNumber', 'testExpiryDate', 'testAnniversaryDate'] as const) {
			await expect(view.value(field)).toBeHidden();
		}
	}
}

test.describe(
	'Desk-based group 1 annual appeals',
	{ tag: ['@regression', '@test-result', '@desk-based', '@desk-based-group-1'] },
	() => {
		test.setTimeout(60_000);

		const vehicleTypes: VehicleType[] = ['psv', 'hgv', 'trl'];
		for (const vehicleType of vehicleTypes) {
			test.describe(`${vehicleType.toUpperCase()} ${appeals[vehicleType].name}`, () => {
				test.use({ vehicleType });
				test('creates a PASS with the correct desk-based fields and automatic timestamps', async ({
					page,
					appeal,
					testResultsApi,
				}) => {
					const expected = appeal.builder.build();
					const pages = new PageFactory(page);
					const startedAt = Date.now();
					await selectAppeal(pages, appeal.record, vehicleType);
					await fillDeskBasedAppealTest(pages, expected);
					await submitContingencyTest(pages, 'POST');
					await verifySavedContingencyTest(pages, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved annual appeal URL must contain the test result ID.');
					const saved = await testResultsApi.get(appeal.record.systemNumber, id);
					expect(Date.parse(saved.testStartTimestamp)).toBeGreaterThanOrEqual(startedAt);
					expect(Date.parse(saved.testEndTimestamp)).toBeLessThanOrEqual(Date.now());
					await verifyAppeal(pages, expected, saved);
				});
			});
		}

		test('creates a PSV PASS without optional expiry or odometer details', async ({ page, appeal, testResultsApi }) => {
			const expected = appeal.builder.withoutOptionalDetails().build();
			const pages = new PageFactory(page);
			await selectAppeal(pages, appeal.record, 'psv');
			await fillDeskBasedAppealTest(pages, expected);
			await submitContingencyTest(pages, 'POST');
			await verifySavedContingencyTest(pages, expected);
			const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
			if (!id) throw new Error('Saved annual appeal URL must contain the test result ID.');
			await verifyAppeal(pages, expected, await testResultsApi.get(appeal.record.systemNumber, id));
		});

		test('amends a PSV appeal PASS to FAIL to PASS and preserves both original decisions', async ({
			page,
			appeal,
			testResultsApi,
		}) => {
			const original = await testResultsApi.create(appeal.builder.build());
			const versions = [original];
			const pages = new PageFactory(page);
			for (const result of [TestResults.FAIL, TestResults.PASS]) {
				if (result === TestResults.FAIL) appeal.builder.fail();
				else appeal.builder.pass();
				appeal.builder
					.withReason(`Correct annual appeal decision to ${result.toUpperCase()}`)
					.withNotes(`Annual appeal reviewed and corrected to ${result.toUpperCase()}`);
				const expected = appeal.builder.build();
				expected.testTypes[0].testAnniversaryDate = dayjs().add(6, 'months').startOf('day').toISOString();
				await openTechnicalRecord(pages, appeal.record);
				await viewContingencyTest(pages, appeals.psv.name);
				await startTestAmendment(pages);
				await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
				await pages.amendTestResultPage.test.fill({
					testResult: result,
					certificateNumber: expected.testTypes[0].certificateNumber,
					testExpiryDate: expected.testTypes[0].testExpiryDate,
					testAnniversaryDate: expected.testTypes[0].testAnniversaryDate,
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
						...versions.toReversed().map((version) => version.reasonForCreation ?? ''),
					]);
					await verifyAppeal(pages, expected, saved);
				}
				expect(saved.testHistory).toHaveLength(versions.length);
				for (const version of versions) {
					expect(saved.testHistory).toContainEqual(
						expect.objectContaining({
							reasonForCreation: version.reasonForCreation,
							testTypes: [
								expect.objectContaining({
									testResult: version.testTypes[0].testResult,
									certificateNumber: version.testTypes[0].certificateNumber,
									additionalNotesRecorded: version.testTypes[0].additionalNotesRecorded,
								}),
							],
						})
					);
				}
				const historical = saved.testHistory?.find((version) => version.createdAt === original.createdAt);
				if (!historical) throw new Error('The original annual appeal must be retained in history.');
				await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
				await expect(pages.viewTestResultPage.result).toHaveText(
					new RegExp(`^${original.testTypes[0].testResult}$`, 'i')
				);
				await pages.viewTestResultPage.accordions.open();
				await verifyContingencyTest(pages, original, []);
				await verifyAppeal(pages, original, historical);
				versions.push(saved);
			}
		});

		test.describe('HGV appeal amendments', () => {
			test.use({ vehicleType: 'hgv' });
			test('amends notes without exposing result or certificate controls and preserves history', async ({
				page,
				appeal,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(appeal.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, appeal.record);
				await viewContingencyTest(pages, appeals.hgv.name);
				await startTestAmendment(pages);
				await pages.amendTestResultPage.test.open();
				for (const field of ['testResult', 'certificateNumber', 'testExpiryDate', 'testTypeStartTimestamp'] as const) {
					await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
				}
				await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
				const expected = appeal.builder
					.withReason('Correct annual appeal supporting information')
					.withNotes('Reviewed HGV annual appeal supporting documents')
					.build();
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
					await verifyAppeal(pages, expected, saved);
				}
				expect(saved.testHistory).toHaveLength(1);
				expect(saved.testHistory?.[0].testTypes[0].additionalNotesRecorded).toBe(
					original.testTypes[0].additionalNotesRecorded
				);
			});
		});

		test.describe('Trailer appeal cancellation', () => {
			test.use({ vehicleType: 'trl' });
			test('cancels a submitted appeal and retains its original PASS', async ({ page, appeal, testResultsApi }) => {
				const original = await testResultsApi.create(appeal.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, appeal.record);
				await viewContingencyTest(pages, appeals.trl.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'Annual appeal submitted against the wrong trailer';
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
		});

		test('requires a certificate for a PSV annual appeal', async ({ page, appeal }) => {
			const pages = new PageFactory(page);
			await selectAppeal(pages, appeal.record, 'psv');
			await fillDeskBasedAppealTest(pages, appeal.builder.build());
			await pages.createTestResultPage.test.fill({ certificateNumber: '' });
			await pages.createTestResultPage.reviewButton.click();
			await expect(pages.createTestResultPage.errorSummary).toContainText('Certificate number is required');
		});

		test.describe('HGV EU category validation', () => {
			test.use({ vehicleType: 'hgv' });
			test('requires an EU vehicle category without requiring hidden contingency fields', async ({ page, appeal }) => {
				const pages = new PageFactory(page);
				await selectAppeal(pages, appeal.record, 'hgv');
				await fillDeskBasedAppealTest(pages, appeal.builder.build());
				await pages.createTestResultPage.vehicle.fill({ euVehicleCategory: 'null' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('EU Vehicle Category is required');
				await expect(pages.createTestResultPage.errorSummary).not.toContainText('Contingency Test Number');
			});
		});
	}
);
