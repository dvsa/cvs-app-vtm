import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import { type TestTypeSelection, getTestTypeByName } from '../../api/test-types.api';
import { Group1214TestBuilder } from '../../builders/group-12-14-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { PsvBuilder } from '../../builders/vehicle/psv.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import {
	abandonContingencyTest,
	fillContingencyTest,
	startContingencyTest,
	submitContingencyTest,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';
import { addDefect } from '../../workflows/test-result/defects/add-defect.workflow';

const group12And14TypeIds = ['117', '108', '109', '110', '114', '71', '72', '73', '77', '80'];

interface GroupScenario {
	vehicleType: 'hgv' | 'trl' | 'psv';
	typeOfTest: 'contingency' | 'completion';
	testTypeName: string;
}

const scenarios: GroupScenario[] = [
	{
		vehicleType: 'hgv',
		typeOfTest: 'contingency',
		testTypeName: 'Paid prohibition clearance (retest with certification)',
	},
	{
		vehicleType: 'trl',
		typeOfTest: 'contingency',
		testTypeName: 'Paid prohibition clearance (retest with certification)',
	},
	{
		vehicleType: 'psv',
		typeOfTest: 'completion',
		testTypeName: 'Paid prohibition clearance (retest with certificate)',
	},
];

interface GroupTestScenario {
	record: CreatedTechnicalRecord;
	builder: Group1214TestBuilder;
	testType: TestTypeSelection;
}

const test = apiTest.extend<{
	scenario: GroupScenario;
	groupTest: GroupTestScenario;
}>({
	scenario: [scenarios[0], { option: true }],
	groupTest: async ({ scenario, request, apiConfig, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			scenario.vehicleType === 'hgv'
				? new HgvBuilder().current().testable().withVrm().build()
				: scenario.vehicleType === 'trl'
					? new TrlBuilder().current().testable().withTrailerId().build()
					: new PsvBuilder().current().testable().withVrm().build();
		const [record, visit, testType] = await Promise.all([
			technicalRecordsApi.create(vehicle),
			testResultsApi.getVisit(),
			getTestTypeByName(request, apiConfig, scenario.typeOfTest, scenario.testTypeName),
		]);
		expect(group12And14TypeIds, `Resolved ${scenario.testTypeName} must be a group 12/14 type`).toContain(testType.id);
		expect(testType.typeOfTest ?? TypeOfTest.CONTINGENCY).toBe(scenario.typeOfTest);
		await use({ record, builder: new Group1214TestBuilder(vehicle, record, visit, testType), testType });
	},
});

async function createGroupTest(
	pages: PageFactory,
	api: TestResultsApi,
	record: CreatedTechnicalRecord,
	expected: TestResultSchema,
	testType: TestTypeSelection
): Promise<void> {
	await startContingencyTest(pages, record, testType.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === testType.id);
	const form = pages.createTestResultPage;
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: expected.vehicleType !== 'trl' });
	await form.test.open();
	await expect(form.test.fields.testResult.locator).toBeHidden();
	await expect(form.defects.locator).toBeVisible();
	if (expected.typeOfTest === TypeOfTest.CONTINGENCY) {
		await expect(form.test.fields.contingencyTestNumber.locator).toBeVisible();
		await expect(form.test.fields.certificateNumber.locator).toBeHidden();
		await expect(form.test.fields.prohibitionIssued.locator).toBeHidden();
		await expect(form.test.fields.testTypeStartTimestamp.locator).toBeVisible();
		await expect(form.test.fields.testTypeEndTimestamp.locator).toBeVisible();
		await fillContingencyTest(pages, expected);
	} else {
		await form.seatbelts.open();
		await expect(form.seatbelts.locator).toBeVisible();
		await fillCompletionTest(pages, expected);
	}
	if (expected.testTypes[0].testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}
	await expect(pages.viewTechnicalRecordPage.testHistory.locator('#test-record-summary-result-0')).toHaveText(
		new RegExp(`^\\s*${expected.testTypes[0].testResult}\\s*$`, 'i')
	);
	const resultId = new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!resultId) throw new Error('Saved group 12/14 test URL must contain the test result ID.');
	const saved = await api.get(expected.systemNumber, resultId);
	expect(saved.typeOfTest).toBe(expected.typeOfTest);
	expect(saved.testTypes[0].testTypeId).toBe(testType.id);
	expect(saved.testTypes[0].testResult).toBe(expected.testTypes[0].testResult);
	expect(saved.testTypes[0].prohibitionIssued ?? null).toBeNull();
	expect(saved.testTypes[0].defects).toEqual(expected.testTypes[0].defects);
	expect(Number.isFinite(Date.parse(saved.testStartTimestamp))).toBe(true);
	expect(Number.isFinite(Date.parse(saved.testEndTimestamp))).toBe(true);
	expect(saved.testTypes[0].testTypeStartTimestamp).toBe(saved.testStartTimestamp);
	expect(saved.testTypes[0].testTypeEndTimestamp).toBe(saved.testEndTimestamp);
	if (expected.typeOfTest === TypeOfTest.CONTINGENCY) {
		await verifySavedContingencyTest(pages, expected, [expected.reasonForCreation ?? '']);
	} else {
		expect(saved.testTypes[0].seatbeltInstallationCheckDate).toBe(expected.testTypes[0].seatbeltInstallationCheckDate);
		expect(saved.testTypes[0].numberOfSeatbeltsFitted).toBe(expected.testTypes[0].numberOfSeatbeltsFitted);
		expect(saved.testTypes[0].lastSeatbeltInstallationCheckDate).toBe(
			expected.testTypes[0].lastSeatbeltInstallationCheckDate
		);
		await viewContingencyTest(pages, testType.name);
		await verifyCompletionTest(pages, saved, testType.name);
		await pages.page.reload();
		await pages.viewTestResultPage.accordions.open();
		await verifyCompletionTest(pages, saved, testType.name);
	}
}

async function fillCompletionTest(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const form = pages.createTestResultPage;
	for (const defect of expected.testTypes[0].defects) await addDefect(pages, defect);
	await form.vehicle.fill({
		countryOfRegistration: 'Great Britain and Northern Ireland - GB',
		euVehicleCategory: expected.euVehicleCategory,
		odometerReading: expected.odometerReading,
		odometerReadingUnits: expected.odometerReadingUnits,
	});
	await form.seatbelts.fill({
		seatbeltInstallationCheckDate: expected.testTypes[0].seatbeltInstallationCheckDate,
		numberOfSeatbeltsFitted: expected.testTypes[0].numberOfSeatbeltsFitted,
		lastSeatbeltInstallationCheckDate: expected.testTypes[0].lastSeatbeltInstallationCheckDate,
	});
	await form.notes.fill({ additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded });
	await form.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
}

async function verifyCompletionTest(pages: PageFactory, saved: TestResultSchema, typeName: string): Promise<void> {
	await expect(pages.viewTestResultPage.heading).toContainText(typeName);
	await expect(pages.viewTestResultPage.vin).toHaveText(saved.vin);
	await expect(pages.viewTestResultPage.result).toHaveText(
		new RegExp(`^\\s*${saved.testTypes[0].testResult}\\s*$`, 'i')
	);
	await expect(pages.viewTestResultPage.value('additionalNotesRecorded')).toHaveText(
		saved.testTypes[0].additionalNotesRecorded ?? ''
	);
	if (saved.testStationPNumber) {
		await expect(pages.viewTestResultPage.testFacility).toContainText(saved.testStationPNumber);
	}
}

test.describe(
	'Groups 12 and 14 prohibition-clearance tests',
	{ tag: ['@regression', '@test-result', '@group-12-14'] },
	() => {
		test.setTimeout(60_000);

		for (const scenario of scenarios) {
			test.describe(`${scenario.vehicleType.toUpperCase()} ${scenario.typeOfTest} test`, () => {
				test.use({ scenario });
				test('creates a PASS with the selected prohibition-clearance type', async ({
					page,
					groupTest,
					testResultsApi,
				}) => {
					await createGroupTest(
						new PageFactory(page),
						testResultsApi,
						groupTest.record,
						groupTest.builder.pass().build(),
						groupTest.testType
					);
				});
			});
		}

		const hgv = scenarios.find((scenario) => scenario.vehicleType === 'hgv');
		const psv = scenarios.find((scenario) => scenario.vehicleType === 'psv');
		if (!hgv || !psv) throw new Error('HGV and PSV representative scenarios are required.');

		for (const scenario of [hgv, psv]) {
			test.describe(`${scenario.vehicleType.toUpperCase()} outcomes`, () => {
				test.use({ scenario });

				test('creates a FAIL with an unrepaired major defect', async ({ page, groupTest, testResultsApi }) => {
					await createGroupTest(
						new PageFactory(page),
						testResultsApi,
						groupTest.record,
						groupTest.builder.fail().build(),
						groupTest.testType
					);
				});

				test('creates a PRS with a repaired major defect', async ({ page, groupTest, testResultsApi }) => {
					await createGroupTest(
						new PageFactory(page),
						testResultsApi,
						groupTest.record,
						groupTest.builder.prs().build(),
						groupTest.testType
					);
				});

				test('creates an ABANDONED test with a reason and notes', async ({ page, groupTest, testResultsApi }) => {
					await createGroupTest(
						new PageFactory(page),
						testResultsApi,
						groupTest.record,
						groupTest.builder.abandoned().build(),
						groupTest.testType
					);
				});
			});
		}
	}
);
