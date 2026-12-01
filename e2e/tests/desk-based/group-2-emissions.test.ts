import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import {
	DeskBasedEmissionsTestBuilder,
	type EmissionsModification,
} from '../../builders/desk-based-emissions-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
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
	fillDeskBasedEmissionsTest,
	fillEmissions,
} from '../../workflows/test-result/desk-based-emissions-test.workflow';
import { verifyDeskBasedTest } from '../../workflows/test-result/desk-based-test.workflow';

const declarations = {
	conformity: {
		id: '403',
		name: 'Declaration of Conformity for fitment of approved exhaust abatement device',
		taxonomy: [
			'DBA',
			'LEC',
			'LEC without inspection',
			'Declaration of Conformity for fitment of approved exhaust abatement device',
		],
	},
	testing: {
		id: '404',
		name: 'Declaration of testing of approved exhaust abatement device',
		taxonomy: ['DBA', 'LEC', 'LEC without inspection', 'Declaration of testing of approved exhaust abatement device'],
	},
	appeal: { id: '415', name: 'RPC/LEC3 Appeal', taxonomy: ['DBA', 'Appeal', 'RPC/LEC3 Appeal'] },
};

interface Scenario {
	vehicleType: 'psv' | 'hgv';
	declaration: keyof typeof declarations;
	modification: EmissionsModification;
	limit: string;
}

const scenarios: Scenario[] = [
	{ vehicleType: 'psv', declaration: 'conformity', modification: 'p', limit: '9.999' },
	{ vehicleType: 'hgv', declaration: 'testing', modification: 'm', limit: '1.234' },
	{ vehicleType: 'hgv', declaration: 'appeal', modification: 'g', limit: '2.5' },
];

const test = apiTest.extend<{
	scenario: Scenario;
	emissions: { record: CreatedTechnicalRecord; builder: DeskBasedEmissionsTestBuilder };
}>({
	scenario: [scenarios[0], { option: true }],
	emissions: async ({ scenario, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			scenario.vehicleType === 'psv'
				? new PsvBuilder().testable().withVrm().build()
				: new HgvBuilder().testable().withVrm().build();
		const [record, visit] = await Promise.all([technicalRecordsApi.create(vehicle), testResultsApi.getVisit()]);
		await use({
			record,
			builder: new DeskBasedEmissionsTestBuilder(vehicle, record, visit, declarations[scenario.declaration])
				.withModification(scenario.modification)
				.withSmokeLimit(scenario.limit),
		});
	},
});

async function selectEmissions(pages: PageFactory, record: CreatedTechnicalRecord, scenario: Scenario) {
	const declaration = declarations[scenario.declaration];
	await startContingencyTest(pages, record, declaration.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === declaration.id);
	const form = pages.createTestResultPage;
	for (const section of [
		form.defects,
		form.customDefects,
		form.requiredStandards,
		form.seatbelts,
		form.weights,
		form.reasonForCreation,
	]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.abandonButton.locator).toBeHidden();
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: scenario.vehicleType === 'psv' });
	await form.test.open();
	for (const field of [
		'testResult',
		'prohibitionIssued',
		'contingencyTestNumber',
		'testTypeStartTimestamp',
		'testTypeEndTimestamp',
	] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
	await expect(form.test.fields.certificateNumber.locator).toBeVisible();
	await expect(form.emissions.locator).toBeVisible();
}

async function verifyEmissions(pages: PageFactory, expected: TestResultSchema, saved: TestResultSchema): Promise<void> {
	await verifyDeskBasedTest(pages, expected, saved);
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(actual.certificateNumber).toBe(type.certificateNumber);
	await expect(pages.viewTestResultPage.value('certificateNumber')).toHaveText(type.certificateNumber ?? '');
	expect(actual.testExpiryDate?.slice(0, 10) ?? null).toBe(type.testExpiryDate?.slice(0, 10) ?? null);
	if (type.testExpiryDate) {
		const [year, month, day] = type.testExpiryDate.slice(0, 10).split('-');
		await expect(pages.viewTestResultPage.value('testExpiryDate')).toHaveText(`${day}/${month}/${year}`);
	}
	for (const field of [
		'emissionStandard',
		'fuelType',
		'modType',
		'modificationTypeUsed',
		'particulateTrapFitted',
		'particulateTrapSerialNumber',
	] as const) {
		expect(actual[field] ?? null).toEqual(type[field] ?? null);
	}
	expect(actual.smokeTestKLimitApplied).toBe(type.smokeTestKLimitApplied);
	await expect(pages.viewTestResultPage.emissions.locator).toBeHidden();
	expect(saved.odometerReading ?? null).toBe(expected.odometerReading ?? null);
}

test.describe(
	'Desk-based group 2 emissions declarations and appeals',
	{ tag: ['@regression', '@test-result', '@desk-based', '@desk-based-group-2'] },
	() => {
		test.setTimeout(75_000);
		for (const scenario of scenarios) {
			test.describe(`${scenario.vehicleType.toUpperCase()} ${declarations[scenario.declaration].name}`, () => {
				test.use({ scenario });
				test(`creates PASS with modification ${scenario.modification} and smoke limit ${scenario.limit}`, async ({
					page,
					emissions,
					testResultsApi,
				}) => {
					const pages = new PageFactory(page);
					const expected = emissions.builder.build();
					const startedAt = Date.now();
					await selectEmissions(pages, emissions.record, scenario);
					await fillDeskBasedEmissionsTest(pages, expected);
					await pages.createTestResultPage.emissions.open();
					await expect(pages.createTestResultPage.emissions.fields.modificationTypeUsed.locator).toBeVisible({
						visible: scenario.modification !== 'p',
					});
					await expect(pages.createTestResultPage.emissions.fields.particulateTrapFitted.locator).toBeVisible({
						visible: scenario.modification === 'p',
					});
					await expect(pages.createTestResultPage.emissions.fields.particulateTrapSerialNumber.locator).toBeVisible({
						visible: scenario.modification === 'p',
					});
					await submitContingencyTest(pages, 'POST');
					await verifySavedContingencyTest(pages, expected);
					const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
					if (!id) throw new Error('Saved emissions declaration URL must contain the test result ID.');
					const saved = await testResultsApi.get(emissions.record.systemNumber, id);
					expect(Date.parse(saved.testStartTimestamp)).toBeGreaterThanOrEqual(startedAt);
					expect(Date.parse(saved.testEndTimestamp)).toBeLessThanOrEqual(Date.now());
					await verifyEmissions(pages, expected, saved);
				});
			});
		}

		test('creates PSV PASS with zero smoke limit and no optional modification, expiry or odometer', async ({
			page,
			emissions,
			scenario,
			testResultsApi,
		}) => {
			const expected = emissions.builder.withoutOptionalDetails().build();
			const pages = new PageFactory(page);
			await selectEmissions(pages, emissions.record, scenario);
			await fillDeskBasedEmissionsTest(pages, expected);
			await submitContingencyTest(pages, 'POST');
			await verifySavedContingencyTest(pages, expected);
			const id = new URL(page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
			if (!id) throw new Error('Saved emissions declaration URL must contain the test result ID.');
			await verifyEmissions(pages, expected, await testResultsApi.get(emissions.record.systemNumber, id));
		});

		for (const scenario of scenarios.slice(0, 2)) {
			test.describe(`${scenario.vehicleType.toUpperCase()} emissions amendments`, () => {
				test.use({ scenario });
				test('amends PASS to FAIL to PASS, preserving emissions and both historical decisions', async ({
					page,
					emissions,
					testResultsApi,
				}) => {
					const original = await testResultsApi.create(emissions.builder.build());
					const versions = [original];
					const pages = new PageFactory(page);
					for (const result of [TestResults.FAIL, TestResults.PASS]) {
						if (result === TestResults.FAIL) emissions.builder.fail();
						else emissions.builder.pass();
						if (scenario.vehicleType === 'psv')
							emissions.builder.withSmokeLimit(result === TestResults.FAIL ? '0.5' : '1.111');
						const expected = emissions.builder
							.withReason(`Correct emissions decision to ${result.toUpperCase()}`)
							.withNotes(`Emissions reviewed for ${result.toUpperCase()}`)
							.build();
						await openTechnicalRecord(pages, emissions.record);
						await viewContingencyTest(pages, declarations[scenario.declaration].name);
						await startTestAmendment(pages);
						await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
						if (scenario.vehicleType === 'psv' && result === TestResults.FAIL) await fillEmissions(pages, expected);
						await pages.amendTestResultPage.test.fill({
							testResult: result,
							certificateNumber: expected.testTypes[0].certificateNumber,
							testExpiryDate: expected.testTypes[0].testExpiryDate,
						});
						if (scenario.vehicleType === 'psv' && result === TestResults.PASS) await fillEmissions(pages, expected);
						if (scenario.vehicleType === 'hgv') await expect(pages.amendTestResultPage.emissions.locator).toBeHidden();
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
							await verifyEmissions(pages, expected, saved);
						}
						expect(saved.testHistory).toHaveLength(versions.length);
						for (const version of versions) {
							const historical = saved.testHistory?.find((item) => item.createdAt === version.createdAt);
							if (!historical) throw new Error('Every prior emissions decision must be retained in history.');
							expect(historical.testTypes).toEqual(version.testTypes);
						}
						const historical = saved.testHistory?.find((item) => item.createdAt === original.createdAt);
						if (!historical) throw new Error('The original emissions declaration must be retained.');
						await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
						await expect(pages.viewTestResultPage.result).toHaveText(/^pass$/i);
						await pages.viewTestResultPage.accordions.open();
						await verifyContingencyTest(pages, original, []);
						await verifyEmissions(pages, original, historical);
						versions.push(saved);
					}
				});
			});
		}

		test('cancels a submitted declaration while preserving emissions and original PASS', async ({
			page,
			emissions,
			testResultsApi,
		}) => {
			const original = await testResultsApi.create(emissions.builder.build());
			const pages = new PageFactory(page);
			await openTechnicalRecord(pages, emissions.record);
			await viewContingencyTest(pages, declarations.conformity.name);
			await pages.viewTestResultPage.cancelTestButton.click();
			const reason = 'Emissions declaration submitted against the wrong vehicle';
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
			await verifyEmissions(pages, original, saved);
		});

		test('requires a certificate and both particulate-trap details', async ({ page, emissions, scenario }) => {
			const expected = emissions.builder.build();
			expected.testTypes[0].particulateTrapFitted = '';
			expected.testTypes[0].particulateTrapSerialNumber = '';
			expected.testTypes[0].certificateNumber = '';
			const pages = new PageFactory(page);
			await selectEmissions(pages, emissions.record, scenario);
			await fillDeskBasedEmissionsTest(pages, expected);
			await pages.createTestResultPage.reviewButton.click();
			for (const message of [
				'Certificate number is required',
				'Particulate trap fitted is required',
				'Particulate trap serial number is required',
			]) {
				await expect(pages.createTestResultPage.errorSummary).toContainText(message);
			}
		});

		for (const modification of ['m', 'g'] as const) {
			test(`requires modification details for modification ${modification}`, async ({ page, emissions, scenario }) => {
				const expected = emissions.builder.withModification(modification).build();
				expected.testTypes[0].modificationTypeUsed = '';
				const pages = new PageFactory(page);
				await selectEmissions(pages, emissions.record, scenario);
				await fillDeskBasedEmissionsTest(pages, expected);
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('Modification type used is required');
			});
		}

		for (const limit of ['10', '0.1234']) {
			test(`rejects smoke limit ${limit} above the maximum or three-decimal precision`, async ({
				page,
				emissions,
				scenario,
			}) => {
				const pages = new PageFactory(page);
				await selectEmissions(pages, emissions.record, scenario);
				await fillDeskBasedEmissionsTest(pages, emissions.builder.build());
				await pages.createTestResultPage.emissions.fill({ smokeTestKLimitApplied: limit });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText(
					'Smoke test K limit applied must be less than or equal to 9.999'
				);
			});
		}
	}
);
