import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import { type TestTypeSelection, getTestTypeById } from '../../api/test-types.api';
import { Group1516LecTestBuilder } from '../../builders/group-15-16-lec-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import {
	fillContingencyTest,
	startContingencyTest,
	submitContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { fillEmissions } from '../../workflows/test-result/desk-based-emissions-test.workflow';

const group15And16TypeIds = ['39', '201', '45', '44'];

interface LecScenario {
	id: string;
	vehicleType: 'psv' | 'hgv';
	linkedTest: boolean;
	coverFail: boolean;
}

const scenarios: LecScenario[] = [
	{ id: '39', vehicleType: 'psv', linkedTest: true, coverFail: false },
	{ id: '201', vehicleType: 'psv', linkedTest: false, coverFail: true },
	{ id: '44', vehicleType: 'hgv', linkedTest: true, coverFail: false },
	{ id: '45', vehicleType: 'hgv', linkedTest: false, coverFail: true },
];

interface LecTestScenario {
	record: CreatedTechnicalRecord;
	builder: Group1516LecTestBuilder;
	testType: TestTypeSelection;
}

const test = apiTest.extend<{
	scenario: LecScenario;
	lecTest: LecTestScenario;
}>({
	scenario: [scenarios[0], { option: true }],
	lecTest: async ({ scenario, request, apiConfig, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			scenario.vehicleType === 'psv'
				? new PsvBuilder().current().testable().withVrm().build()
				: new HgvBuilder().current().testable().withVrm().build();
		const [record, visit, testType] = await Promise.all([
			technicalRecordsApi.create(vehicle),
			testResultsApi.getVisit(),
			getTestTypeById(request, apiConfig, 'contingency', scenario.id),
		]);
		expect(group15And16TypeIds).toContain(testType.id);
		expect(testType.typeOfTest ?? TypeOfTest.CONTINGENCY).toBe(TypeOfTest.CONTINGENCY);
		await use({ record, builder: new Group1516LecTestBuilder(vehicle, record, visit, testType), testType });
	},
});

async function createLecTest(
	pages: PageFactory,
	api: TestResultsApi,
	record: CreatedTechnicalRecord,
	expected: TestResultSchema,
	testType: TestTypeSelection
): Promise<void> {
	await startContingencyTest(pages, record, testType.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === testType.id);

	const form = pages.createTestResultPage;
	for (const section of [form.defects, form.customDefects, form.requiredStandards, form.seatbelts, form.weights]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.abandonButton.locator).toBeHidden();
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible();
	await form.test.open();
	await expect(form.test.fields.contingencyTestNumber.locator).toBeVisible();
	await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
	await expect(form.test.fields.testResult.locator.getByRole('radio', { name: 'PRS', exact: true })).toBeHidden();
	await expect(form.test.fields.certificateNumber.locator).toBeVisible();
	await expect(form.test.fields.testExpiryDate.locator).toBeVisible();
	await expect(form.test.fields.testTypeStartTimestamp.locator).toBeVisible();
	await expect(form.test.fields.testTypeEndTimestamp.locator).toBeVisible();
	await expect(form.test.fields.prohibitionIssued.locator).toBeVisible();
	await expect(form.emissions.locator).toBeVisible();

	const type = expected.testTypes[0];
	await fillContingencyTest(pages, expected, {
		testResult: type.testResult,
		certificateNumber: type.certificateNumber,
		testExpiryDate: type.testExpiryDate,
		prohibitionIssued: type.prohibitionIssued,
	});
	await fillEmissions(pages, expected);
	await submitContingencyTest(pages, 'POST');

	const resultId = new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!resultId) throw new Error('Saved Group 15/16 LEC URL must contain the test result ID.');
	const saved = await api.get(expected.systemNumber, resultId);
	const actual = saved.testTypes[0];
	await viewContingencyTest(pages, testType.name);
	await verifyLecView(pages, expected, testType.name);
	await pages.page.reload();
	await pages.viewTestResultPage.accordions.open();
	await verifyLecView(pages, expected, testType.name);
	expect(saved.typeOfTest).toBe(TypeOfTest.CONTINGENCY);
	expect(actual.testTypeId).toBe(testType.id);
	expect(actual.testResult).toBe(type.testResult);
	expect(actual.certificateNumber).toBe(type.certificateNumber);
	expect(actual.prohibitionIssued).toBe(type.prohibitionIssued);
	expect(actual.testExpiryDate?.slice(0, 10) ?? null).toBe(type.testExpiryDate?.slice(0, 10) ?? null);
	expect(actual.emissionStandard ?? null).toBe(type.emissionStandard ?? null);
	expect(actual.smokeTestKLimitApplied ?? null).toBe(type.smokeTestKLimitApplied ?? null);
	expect(actual.fuelType ?? null).toBe(type.fuelType ?? null);
	expect(actual.modType ?? null).toEqual(type.modType ?? null);
	expect(actual.modificationTypeUsed ?? null).toBe(type.modificationTypeUsed ?? null);
	expect(actual.particulateTrapFitted ?? null).toBe(type.particulateTrapFitted ?? null);
	expect(actual.particulateTrapSerialNumber ?? null).toBe(type.particulateTrapSerialNumber ?? null);
	expect(Number.isFinite(Date.parse(saved.testStartTimestamp))).toBe(true);
	expect(Number.isFinite(Date.parse(saved.testEndTimestamp))).toBe(true);
}

async function verifyLecView(pages: PageFactory, expected: TestResultSchema, typeName: string): Promise<void> {
	const type = expected.testTypes[0];
	await expect(pages.viewTestResultPage.heading).toContainText(typeName);
	await expect(pages.viewTestResultPage.vin).toHaveText(expected.vin);
	await expect(pages.viewTestResultPage.result).toHaveText(new RegExp(`^\\s*${type.testResult}\\s*$`, 'i'));
	await expect(pages.viewTestResultPage.value('additionalNotesRecorded')).toHaveText(
		type.additionalNotesRecorded ?? ''
	);
	await expect(pages.viewTestResultPage.testFacility).toContainText(expected.testStationPNumber ?? '');
	await expect(pages.viewTestResultPage.emissions.locator).toBeVisible();
}

test.describe(
	'Groups 15 and 16 low emission checks',
	{ tag: ['@regression', '@test-result', '@contingency', '@group-15-16'] },
	() => {
		test.setTimeout(75_000);

		for (const scenario of scenarios) {
			const linkedLabel = scenario.linkedTest ? 'with linked test' : 'without linked test';
			test.describe(`${scenario.vehicleType.toUpperCase()} LEC ${linkedLabel} (${scenario.id})`, () => {
				test.use({ scenario });

				test('creates a PASS with emissions and certificate details', async ({ page, lecTest, testResultsApi }) => {
					await createLecTest(
						new PageFactory(page),
						testResultsApi,
						lecTest.record,
						lecTest.builder.pass().build(),
						lecTest.testType
					);
				});

				if (scenario.coverFail) {
					test('creates a FAIL without emissions measurements', async ({ page, lecTest, testResultsApi }) => {
						await createLecTest(
							new PageFactory(page),
							testResultsApi,
							lecTest.record,
							lecTest.builder.fail().build(),
							lecTest.testType
						);
					});
				}
			});
		}
	}
);
