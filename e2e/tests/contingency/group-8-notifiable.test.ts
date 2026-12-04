import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { type TestTypeSelection, getTestTypeById } from '../../api/test-types.api';
import { Group8NotifiableTestBuilder } from '../../builders/group-8-notifiable-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { TrlBuilder } from '../../builders/vehicle/trl.builder';
import { test as apiTest, expect } from '../../fixtures/api.fixture';
import { PageFactory } from '../../page-objects/page.factory';
import { openTechnicalRecord } from '../../workflows/technical-record/open-technical-record.workflow';
import {
	abandonContingencyTest,
	fillContingencyTest,
	startContingencyTest,
	submitContingencyTest,
	submitTestResult,
	verifySavedContingencyTest,
	viewContingencyTest,
} from '../../workflows/test-result/contingency-test.workflow';

const group8NotifiableTypeIds = ['47', '48'];

interface NotifiableScenario {
	id: string;
	vehicleType: 'hgv' | 'trl';
}

const scenarios: NotifiableScenario[] = [
	{ id: '47', vehicleType: 'hgv' },
	{ id: '48', vehicleType: 'hgv' },
	{ id: '47', vehicleType: 'trl' },
	{ id: '48', vehicleType: 'trl' },
];

interface NotifiableTestScenario {
	record: CreatedTechnicalRecord;
	builder: Group8NotifiableTestBuilder;
	testType: TestTypeSelection;
}

const test = apiTest.extend<{
	scenario: NotifiableScenario;
	notifiableTest: NotifiableTestScenario;
}>({
	scenario: [scenarios[0], { option: true }],
	notifiableTest: async ({ scenario, request, apiConfig, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			scenario.vehicleType === 'hgv'
				? new HgvBuilder().current().testable().withVrm().build()
				: new TrlBuilder().current().testable().withTrailerId().build();
		const [record, visit, testType] = await Promise.all([
			technicalRecordsApi.create(vehicle),
			testResultsApi.getVisit(),
			getTestTypeById(request, apiConfig, TypeOfTest.CONTINGENCY, scenario.id),
		]);
		expect(group8NotifiableTypeIds).toContain(testType.id);
		expect(testType.typeOfTest ?? TypeOfTest.CONTINGENCY).toBe(TypeOfTest.CONTINGENCY);
		await use({ record, builder: new Group8NotifiableTestBuilder(vehicle, record, visit, testType), testType });
	},
});

async function createNotifiableTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	expected: TestResultSchema,
	testType: TestTypeSelection
): Promise<void> {
	await startContingencyTest(pages, record, testType.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === testType.id);

	const form = pages.createTestResultPage;
	for (const section of [form.defects, form.customDefects, form.requiredStandards, form.seatbelts]) {
		await expect(section.locator).toBeHidden();
	}
	await expect(form.abandonButton.locator).toBeVisible();
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeVisible({ visible: expected.vehicleType !== 'trl' });
	await form.test.open();
	await expect(form.test.fields.contingencyTestNumber.locator).toBeVisible();
	await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
	await expect(form.test.fields.testResult.locator.getByRole('radio', { name: 'PRS', exact: true })).toBeHidden();
	await expect(form.test.fields.issueRequired.locator).toBeVisible();
	await expect(form.test.fields.certificateNumber.locator).toBeHidden();
	await expect(form.test.fields.testExpiryDate.locator).toBeHidden();
	await expect(form.test.fields.testTypeStartTimestamp.locator).toBeVisible();
	await expect(form.test.fields.testTypeEndTimestamp.locator).toBeVisible();
	await expect(form.test.fields.prohibitionIssued.locator).toBeVisible();

	const type = expected.testTypes[0];
	await fillContingencyTest(pages, expected, {
		testResult: type.testResult === TestResults.ABANDONED ? TestResults.PASS : type.testResult,
		issueRequired: type.testResult === TestResults.FAIL ? null : (type.centralDocs?.issueRequired ?? false),
		prohibitionIssued: type.prohibitionIssued,
	});
	if (type.testResult === TestResults.ABANDONED) {
		await abandonContingencyTest(pages, expected);
	} else {
		await submitContingencyTest(pages, 'POST');
	}

	await verifySavedContingencyTest(pages, expected, [expected.reasonForCreation ?? '']);
}

test.describe(
	'Group 8 HGV/TRL notifiable alterations',
	{ tag: ['@regression', '@test-result', '@contingency', '@group-8-notifiable'] },
	() => {
		test.setTimeout(60_000);

		for (const scenario of scenarios) {
			test.describe(`${scenario.vehicleType.toUpperCase()} notifiable type ${scenario.id}`, () => {
				test.use({ scenario });

				test('creates a PASS', async ({ page, notifiableTest }) => {
					await createNotifiableTest(
						new PageFactory(page),
						notifiableTest.record,
						notifiableTest.builder.build(),
						notifiableTest.testType
					);
				});
			});
		}

		const hgv = scenarios.find((scenario) => scenario.vehicleType === 'hgv' && scenario.id === '48');
		const trl = scenarios.find((scenario) => scenario.vehicleType === 'trl' && scenario.id === '47');
		if (!hgv || !trl) throw new Error('Representative HGV and TRL notifiable scenarios are required.');

		test.describe('HGV notifiable outcomes', () => {
			test.use({ scenario: hgv });

			test('creates a FAIL', async ({ page, notifiableTest }) => {
				await createNotifiableTest(
					new PageFactory(page),
					notifiableTest.record,
					notifiableTest.builder.fail().build(),
					notifiableTest.testType
				);
			});

			test('creates an ABANDONED test with a reason and notes', async ({ page, notifiableTest }) => {
				await createNotifiableTest(
					new PageFactory(page),
					notifiableTest.record,
					notifiableTest.builder.abandoned().build(),
					notifiableTest.testType
				);
			});
		});

		test.describe('TRL notifiable cancellation', () => {
			test.use({ scenario: trl });

			test('cancels a submitted PASS and records its history', async ({ page, notifiableTest, testResultsApi }) => {
				const pages = new PageFactory(page);
				const original = await testResultsApi.create(notifiableTest.builder.build());
				await openTechnicalRecord(pages, notifiableTest.record);
				await viewContingencyTest(pages, notifiableTest.testType.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'Notifiable alteration test submitted against the wrong vehicle';
				await pages.confirmCancelTestPage.reason.fill(reason);
				await submitTestResult(pages, 'PUT', () => pages.confirmCancelTestPage.submitButton.click());
				await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
				await verifySavedContingencyTest(pages, original, [reason, original.reasonForCreation ?? ''], 'cancelled');
				await expect(pages.viewTestResultPage.amendButton.locator).toBeHidden();
				await expect(pages.viewTestResultPage.cancelTestButton.locator).toBeHidden();
				const cancelled = await testResultsApi.get(original.systemNumber, original.testResultId);
				expect(cancelled.testStatus).toBe('cancelled');
				expect(cancelled.reasonForCancellation).toBe(reason);
				expect(cancelled.testHistory).toHaveLength(1);
			});
		});
	}
);
