import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import { DeskBasedGroup4TestBuilder } from '../../builders/desk-based-group-4-test.builder';
import { CarBuilder } from '../../builders/vehicle/car.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { LgvBuilder } from '../../builders/vehicle/lgv.builder';
import { MotorcycleBuilder } from '../../builders/vehicle/motorcycle.builder';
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
import {
	fillDeskBasedGroup4Test,
	hasEnteredDeskBasedDates,
	verifyDeskBasedGroup4Test,
} from '../../workflows/test-result/desk-based-group-4-test.workflow';

const alterations = {
	psv: { id: '409', name: 'Tempo 100', taxonomy: ['DBA', 'Tempo 100'] },
	hgv: {
		id: '423',
		name: 'VTG790 Notifiable Alteration C/T only',
		taxonomy: [
			'DBA',
			'Notifiable Alteration',
			'Paid notifiable alteration without inspection',
			'VTG790 Notifiable Alteration C/T only',
		],
	},
	trl: {
		id: '424',
		name: 'VTG10 Notifiable Alteration',
		taxonomy: [
			'DBA',
			'Notifiable Alteration',
			'Paid notifiable alteration without inspection',
			'VTG10 Notifiable Alteration',
		],
	},
	lgv: { id: '433', name: 'IVA17 Appeal for IVA', taxonomy: ['DBA', 'Appeal', 'IVA17 Appeal for IVA'] },
	car: {
		id: '438',
		name: 'Mutual Recognition Cat E Statutory',
		taxonomy: ['DBA', 'IVA', 'Mutual Recognition Cat E Statutory'],
	},
	motorcycle: { id: '436', name: 'MSVA17 Appeal', taxonomy: ['DBA', 'Appeal', 'MSVA17 Appeal', 'Unbodied vehicle'] },
};

type VehicleType = keyof typeof alterations;
const vehicleTypes: VehicleType[] = ['psv', 'hgv', 'trl', 'lgv', 'car', 'motorcycle'];
const lightVehicles = ['lgv', 'car', 'motorcycle'] as const;

const test = apiTest.extend<{
	vehicleType: VehicleType;
	alteration: { record: CreatedTechnicalRecord; builder: DeskBasedGroup4TestBuilder };
}>({
	vehicleType: ['psv', { option: true }],
	alteration: async ({ vehicleType, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			vehicleType === 'psv'
				? new PsvBuilder().testable().withVrm().build()
				: vehicleType === 'hgv'
					? new HgvBuilder().testable().withVrm().build()
					: vehicleType === 'trl'
						? new TrlBuilder().testable().withTrailerId().build()
						: vehicleType === 'lgv'
							? new LgvBuilder().complete().withVrm().withEUVehicleCategory().build()
							: vehicleType === 'car'
								? new CarBuilder().complete().withVrm().withEUVehicleCategory().build()
								: new MotorcycleBuilder().complete().withVrm().withEUVehicleCategory().build();
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({ record, builder: new DeskBasedGroup4TestBuilder(vehicle, record, visit, alterations[vehicleType]) });
	},
});

async function selectAlteration(pages: PageFactory, record: CreatedTechnicalRecord, expected: TestResultSchema) {
	const vehicleType = expected.vehicleType;
	const entered = hasEnteredDeskBasedDates(expected);
	await startContingencyTest(pages, record, alterations[vehicleType].taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === alterations[vehicleType].id);
	const form = pages.createTestResultPage;
	for (const section of [
		form.defects,
		form.customDefects,
		form.requiredStandards,
		form.seatbelts,
		form.weights,
		form.emissions,
	]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.abandonButton.locator).toBeHidden();
	await expect(form.reasonForCreation.locator).toBeVisible({ visible: entered });
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({
		visible: vehicleType !== 'hgv' && vehicleType !== 'trl',
	});
	await expect(form.test.locator).toBeVisible({ visible: vehicleType !== 'hgv' && vehicleType !== 'trl' });
	if (vehicleType !== 'hgv' && vehicleType !== 'trl') await form.test.open();
	for (const field of ['testResult', 'certificateNumber', 'testTypeStartTimestamp', 'testTypeEndTimestamp'] as const) {
		await expect(form.test.fields[field].locator).toBeVisible({ visible: entered });
	}
	for (const field of ['secondaryCertificateNumber', 'testExpiryDate'] as const) {
		await expect(form.test.fields[field].locator).toBeVisible({ visible: vehicleType === 'psv' });
	}
	for (const field of ['contingencyTestNumber', 'prohibitionIssued', 'testAnniversaryDate'] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
	if (entered) await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
}

async function readSaved(pages: PageFactory, expected: TestResultSchema) {
	await verifySavedContingencyTest(pages, expected);
	const id = new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!id) throw new Error('Saved group 4 URL must contain the test result ID.');
	return id;
}

test.describe(
	'Desk-based group 4 alterations and appeals',
	{ tag: ['@regression', '@test-result', '@desk-based', '@desk-based-group-4'] },
	() => {
		test.setTimeout(75_000);
		for (const vehicleType of vehicleTypes) {
			test.describe(`${vehicleType.toUpperCase()} ${alterations[vehicleType].name}`, () => {
				test.use({ vehicleType });
				test('creates PASS using the vehicle-specific desk-based fields', async ({
					page,
					alteration,
					testResultsApi,
				}) => {
					const expected = alteration.builder.build();
					const pages = new PageFactory(page);
					const startedAt = Date.now();
					await selectAlteration(pages, alteration.record, expected);
					await fillDeskBasedGroup4Test(pages, expected);
					await submitContingencyTest(pages, 'POST');
					const id = await readSaved(pages, expected);
					const saved = await testResultsApi.get(alteration.record.systemNumber, id);
					if (!hasEnteredDeskBasedDates(expected)) {
						expect(Date.parse(saved.testStartTimestamp)).toBeGreaterThanOrEqual(startedAt);
						expect(Date.parse(saved.testEndTimestamp)).toBeLessThanOrEqual(Date.now());
					}
					await verifyDeskBasedGroup4Test(pages, expected, saved);
				});
			});
		}

		for (const vehicleType of lightVehicles) {
			test.describe(`${vehicleType.toUpperCase()} FAIL creation and amendment`, () => {
				test.use({ vehicleType });
				test('creates FAIL then amends to PASS and retains the original decision', async ({
					page,
					alteration,
					testResultsApi,
				}) => {
					const expected = alteration.builder.fail().build();
					const pages = new PageFactory(page);
					await selectAlteration(pages, alteration.record, expected);
					await fillDeskBasedGroup4Test(pages, expected);
					await submitContingencyTest(pages, 'POST');
					const id = await readSaved(pages, expected);
					const original = await testResultsApi.get(alteration.record.systemNumber, id);
					await verifyDeskBasedGroup4Test(pages, expected, original);
					const amended = alteration.builder
						.pass()
						.withReason('Correct desk-based appeal decision')
						.withNotes('Appeal evidence reviewed and accepted')
						.build();
					await startTestAmendment(pages);
					await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
					await pages.amendTestResultPage.test.open();
					await expect(pages.amendTestResultPage.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
					await fillDeskBasedGroup4Test(pages, amended);
					await submitAndVerifyAmendment(pages, amended, original, testResultsApi);
				});
			});
		}

		test('amends PSV PASS to FAIL to PASS with certificates, dates and both historical decisions', async ({
			page,
			alteration,
			testResultsApi,
		}) => {
			const original = await testResultsApi.create(alteration.builder.build());
			const versions = [original];
			const pages = new PageFactory(page);
			for (const result of [TestResults.FAIL, TestResults.PASS]) {
				if (result === TestResults.FAIL) alteration.builder.fail();
				else alteration.builder.pass();
				const expected = alteration.builder
					.withReason(`Correct Tempo decision to ${result.toUpperCase()}`)
					.withNotes(`Tempo documents reviewed for ${result.toUpperCase()}`)
					.build();
				expected.testTypes[0].certificateNumber = result === TestResults.FAIL ? 'REVIEW01' : 'REVIEW02';
				expected.testTypes[0].testAnniversaryDate = dayjs().add(6, 'months').startOf('day').toISOString();
				await openTechnicalRecord(pages, alteration.record);
				await viewContingencyTest(pages, alterations.psv.name);
				await startTestAmendment(pages);
				await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
				await pages.amendTestResultPage.test.fill({
					testResult: result,
					certificateNumber: expected.testTypes[0].certificateNumber,
					secondaryCertificateNumber: expected.testTypes[0].secondaryCertificateNumber,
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
						...versions.toReversed().map((v) => v.reasonForCreation ?? ''),
					]);
					await verifyDeskBasedGroup4Test(pages, expected, saved);
				}
				expect(saved.testHistory).toHaveLength(versions.length);
				for (const version of versions)
					expect(saved.testHistory).toContainEqual(
						expect.objectContaining({ createdAt: version.createdAt, testTypes: version.testTypes })
					);
				const historical = saved.testHistory?.find((v) => v.createdAt === original.createdAt);
				if (!historical) throw new Error('The original Tempo decision must be retained.');
				await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
				await expect(pages.viewTestResultPage.result).toHaveText(/^pass$/i);
				await pages.viewTestResultPage.accordions.open();
				await verifyContingencyTest(pages, original, []);
				await verifyDeskBasedGroup4Test(pages, original, historical);
				versions.push(saved);
			}
		});

		test.describe('HGV supporting-note amendment', () => {
			test.use({ vehicleType: 'hgv' });
			test('amends notes without exposing result or certificate controls', async ({
				page,
				alteration,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(alteration.builder.build());
				const expected = alteration.builder
					.withReason('Correct alteration evidence')
					.withNotes('Reviewed HGV alteration documents')
					.build();
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, alteration.record);
				await viewContingencyTest(pages, alterations.hgv.name);
				await startTestAmendment(pages);
				await pages.amendTestResultPage.test.open();
				for (const field of ['testResult', 'certificateNumber', 'testTypeStartTimestamp'] as const)
					await expect(pages.amendTestResultPage.test.fields[field].locator).toBeHidden();
				await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
				await pages.amendTestResultPage.notes.fill({
					additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded,
				});
				await pages.amendTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
				await submitAndVerifyAmendment(pages, expected, original, testResultsApi);
			});
		});

		test.describe('Trailer alteration cancellation', () => {
			test.use({ vehicleType: 'trl' });
			test('cancels the alteration and preserves its original PASS', async ({ page, alteration, testResultsApi }) => {
				const original = await testResultsApi.create(alteration.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, alteration.record);
				await viewContingencyTest(pages, alterations.trl.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'Alteration submitted against the wrong trailer';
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
				await verifyDeskBasedGroup4Test(pages, original, saved);
			});
		});

		test('creates PSV PASS without optional odometer, secondary certificate or expiry', async ({
			page,
			alteration,
			testResultsApi,
		}) => {
			const expected = alteration.builder.withoutOptionalDetails().build();
			const pages = new PageFactory(page);
			await selectAlteration(pages, alteration.record, expected);
			await fillDeskBasedGroup4Test(pages, expected);
			await submitContingencyTest(pages, 'POST');
			const id = await readSaved(pages, expected);
			await verifyDeskBasedGroup4Test(pages, expected, await testResultsApi.get(alteration.record.systemNumber, id));
		});

		test('rejects a non-alphanumeric PSV secondary certificate', async ({ page, alteration }) => {
			const expected = alteration.builder.build();
			const pages = new PageFactory(page);
			await selectAlteration(pages, alteration.record, expected);
			await fillDeskBasedGroup4Test(pages, expected);
			await pages.createTestResultPage.test.fill({ secondaryCertificateNumber: 'TMP-123!' });
			await pages.createTestResultPage.reviewButton.click();
			await expect(pages.createTestResultPage.errorSummary).toContainText(
				'Secondary Certificate number must be alphanumeric'
			);
		});

		test.describe('Light-vehicle required fields and dates', () => {
			test.use({ vehicleType: 'car' });
			test('requires a certificate, both timestamps and a creation reason', async ({ page, alteration }) => {
				const expected = alteration.builder.build();
				const pages = new PageFactory(page);
				await selectAlteration(pages, alteration.record, expected);
				await fillDeskBasedGroup4Test(pages, expected);
				await pages.createTestResultPage.test.fill({
					certificateNumber: '',
					testTypeStartTimestamp: '',
					testTypeEndTimestamp: '',
				});
				await pages.createTestResultPage.reasonForCreation.fill({ reasonForCreation: '' });
				await pages.createTestResultPage.reviewButton.click();
				for (const message of [
					'Certificate number is required',
					'Test start date and time is required',
					'Test end date and time is required',
					'Reason for creation is required',
				])
					await expect(pages.createTestResultPage.errorSummary).toContainText(message);
			});
			for (const invalid of ['future', 'before-start'] as const) {
				test(`rejects an end timestamp ${invalid}`, async ({ page, alteration }) => {
					const expected = alteration.builder.build();
					const pages = new PageFactory(page);
					await selectAlteration(pages, alteration.record, expected);
					await fillDeskBasedGroup4Test(pages, expected);
					const end =
						invalid === 'future'
							? dayjs().add(1, 'day').toISOString()
							: new Date(Date.parse(expected.testStartTimestamp) - 60_000).toISOString();
					await pages.createTestResultPage.test.fill({ testTypeEndTimestamp: end });
					await pages.createTestResultPage.reviewButton.click();
					await expect(pages.createTestResultPage.errorSummary).toContainText(
						invalid === 'future'
							? 'Test end date and time must be in the past'
							: 'Test end date and time must be ahead of'
					);
				});
			}
		});
	}
);

async function submitAndVerifyAmendment(
	pages: PageFactory,
	expected: TestResultSchema,
	original: TestResultSchema,
	testResultsApi: TestResultsApi
) {
	await submitContingencyTest(pages, 'PUT');
	const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
	for (const reload of [false, true]) {
		if (reload) await pages.page.reload();
		await pages.viewTestResultPage.accordions.open();
		await verifyContingencyTest(pages, expected, [expected.reasonForCreation ?? '', original.reasonForCreation ?? '']);
		await verifyDeskBasedGroup4Test(pages, expected, saved);
	}
	expect(saved.testHistory).toHaveLength(1);
	expect(saved.testHistory?.[0].testTypes).toEqual(original.testTypes);
	await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
	await expect(pages.viewTestResultPage.result).toHaveText(new RegExp(`^${original.testTypes[0].testResult}$`, 'i'));
	await pages.viewTestResultPage.accordions.open();
	await verifyContingencyTest(pages, original, []);
	if (!saved.testHistory?.[0]) throw new Error('The original group 4 decision must be retained.');
	await verifyDeskBasedGroup4Test(pages, original, saved.testHistory[0]);
}
