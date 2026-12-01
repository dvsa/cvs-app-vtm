import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { APIRequestContext } from '@playwright/test';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import type { TestResultsApi } from '../../api/test-results.api';
import { DeskBasedGroup5TestBuilder } from '../../builders/desk-based-group-5-test.builder';
import { HgvBuilder } from '../../builders/vehicle/hgv.builder';
import { LgvBuilder } from '../../builders/vehicle/lgv.builder';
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
	fillDeskBasedGroup5Test,
	hasEnteredGroup5Timestamps,
	verifyDeskBasedGroup5Test,
} from '../../workflows/test-result/desk-based-group-5-test.workflow';

const group5TestTypeIds = { hgv: '441', lgv: '439' } as const;
type VehicleType = keyof typeof group5TestTypeIds;

interface TaxonomyNode {
	id?: string | number;
	name?: string;
	testTypeName?: string;
	nextTestTypesOrCategories?: TaxonomyNode[] | null;
}

interface Group5TestType {
	id: string;
	name: string;
	taxonomy: string[];
}

function isTaxonomyNode(value: unknown): value is TaxonomyNode {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
	if ('id' in value && typeof value.id !== 'string' && typeof value.id !== 'number') return false;
	if ('name' in value && typeof value.name !== 'string') return false;
	if ('testTypeName' in value && typeof value.testTypeName !== 'string') return false;
	if (
		'nextTestTypesOrCategories' in value &&
		value.nextTestTypesOrCategories !== null &&
		(!Array.isArray(value.nextTestTypesOrCategories) || !value.nextTestTypesOrCategories.every(isTaxonomyNode))
	) {
		return false;
	}
	return true;
}

function findTestType(nodes: TaxonomyNode[], id: string, path: string[] = []): Group5TestType | undefined {
	for (const node of nodes) {
		const label = node.name ?? node.testTypeName;
		const nextPath = label ? [...path, label] : path;
		if (String(node.id) === id) {
			if (!nextPath.length) throw new Error(`Desk-based test type ${id} is missing its taxonomy labels.`);
			const name = node.testTypeName ?? label ?? nextPath[nextPath.length - 1];
			if (!name) throw new Error(`Desk-based test type ${id} is missing its name.`);
			return { id, name, taxonomy: nextPath };
		}
		const child = findTestType(node.nextTestTypesOrCategories ?? [], id, nextPath);
		if (child) return child;
	}
	return undefined;
}

async function getGroup5TestType(
	request: APIRequestContext,
	apiConfig: { baseURL: string; accessToken: string },
	id: string
): Promise<Group5TestType> {
	const response = await request.get(`${apiConfig.baseURL}/test-types`, {
		headers: { Authorization: `Bearer ${apiConfig.accessToken}` },
		params: { typeOfTest: 'desk-based' },
	});
	expect(response.status(), 'Loading desk-based test-type taxonomy').toBe(200);
	const data: unknown = await response.json();
	if (!Array.isArray(data) || !data.every(isTaxonomyNode)) {
		throw new Error('Desk-based test-type taxonomy must be an array of taxonomy nodes.');
	}
	const testType = findTestType(data, id);
	if (!testType) throw new Error(`Desk-based test type ${id} was not present in the live taxonomy.`);
	return testType;
}

const test = apiTest.extend<{
	vehicleType: VehicleType;
	group5: {
		record: CreatedTechnicalRecord;
		builder: DeskBasedGroup5TestBuilder;
		testType: Group5TestType;
	};
}>({
	vehicleType: ['hgv', { option: true }],
	group5: async ({ vehicleType, request, apiConfig, technicalRecordsApi, testResultsApi }, use) => {
		const vehicle =
			vehicleType === 'hgv'
				? new HgvBuilder().testable().withVrm().build()
				: new LgvBuilder().complete().withVrm().withEUVehicleCategory().build();
		const [record, visit, testType] = await Promise.all([
			technicalRecordsApi.create(vehicle),
			testResultsApi.getVisit(),
			getGroup5TestType(request, apiConfig, group5TestTypeIds[vehicleType]),
		]);
		await use({
			record,
			builder: new DeskBasedGroup5TestBuilder(vehicle, record, visit, testType),
			testType,
		});
	},
});

async function selectGroup5Test(pages: PageFactory, record: CreatedTechnicalRecord, testType: Group5TestType) {
	await startContingencyTest(pages, record, testType.taxonomy);
	await expect(pages.page).toHaveURL((url) => url.searchParams.get('testType') === testType.id);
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
	const hasEnteredTimestamps = testType.id === group5TestTypeIds.lgv;
	await expect(form.reasonForCreation.locator).toBeVisible({ visible: hasEnteredTimestamps });
	await form.vehicle.open();
	await expect(form.vehicle.fields.odometerReading.locator).toBeHidden();
	await expect(form.vehicle.fields.odometerReadingUnits.locator).toBeHidden();
	await form.test.open();
	await expect(form.test.fields.certificateNumber.locator).toBeVisible();
	await expect(form.test.fields.testExpiryDate.locator).toBeVisible();
	await expect(form.test.fields.testResult.locator).toBeVisible({ visible: hasEnteredTimestamps });
	await expect(form.test.fields.testTypeStartTimestamp.locator).toBeVisible({
		visible: hasEnteredTimestamps,
	});
	await expect(form.test.fields.testTypeEndTimestamp.locator).toBeVisible({
		visible: hasEnteredTimestamps,
	});
	for (const field of ['contingencyTestNumber', 'prohibitionIssued', 'testAnniversaryDate'] as const) {
		await expect(form.test.fields[field].locator).toBeHidden();
	}
	if (hasEnteredTimestamps) {
		await expect(form.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
	}
}

async function verifySavedGroup5Test(
	pages: PageFactory,
	expected: TestResultSchema,
	testType: Group5TestType,
	testResultsApi: TestResultsApi,
	id?: string
): Promise<TestResultSchema> {
	await verifySavedContingencyTest(pages, expected);
	const resultId = id ?? new URL(pages.page.url()).pathname.match(/\/test-result\/([^/]+)\//)?.[1];
	if (!resultId) throw new Error('Saved group 5 test URL must contain the test result ID.');
	const saved = await testResultsApi.get(expected.systemNumber, resultId);
	expect(saved.testTypes[0].testTypeId).toBe(testType.id);
	await verifyDeskBasedGroup5Test(pages, expected, saved);
	return saved;
}

test.describe(
	'Desk-based group 5 approvals',
	{ tag: ['@regression', '@test-result', '@desk-based', '@desk-based-group-5'] },
	() => {
		test.setTimeout(75_000);

		for (const vehicleType of ['hgv', 'lgv'] as const) {
			test.describe(`${vehicleType.toUpperCase()} group 5 approval`, () => {
				test.use({ vehicleType });
				test('creates PASS using the template-specific fields', async ({ page, group5, testResultsApi }) => {
					const expected = group5.builder.build();
					const pages = new PageFactory(page);
					const startedAt = Date.now();
					await selectGroup5Test(pages, group5.record, group5.testType);
					await fillDeskBasedGroup5Test(pages, expected);
					await submitContingencyTest(pages, 'POST');
					const saved = await verifySavedGroup5Test(pages, expected, group5.testType, testResultsApi);
					if (!hasEnteredGroup5Timestamps(expected)) {
						expect(Date.parse(saved.testStartTimestamp)).toBeGreaterThanOrEqual(startedAt);
						expect(Date.parse(saved.testEndTimestamp)).toBeLessThanOrEqual(Date.now());
					}
				});
			});
		}

		test('creates HGV PASS without the optional expiry date', async ({ page, group5, testResultsApi }) => {
			const expected = group5.builder.withoutOptionalExpiry().build();
			const pages = new PageFactory(page);
			await selectGroup5Test(pages, group5.record, group5.testType);
			await fillDeskBasedGroup5Test(pages, expected);
			await submitContingencyTest(pages, 'POST');
			await verifySavedGroup5Test(pages, expected, group5.testType, testResultsApi);
		});

		test.describe('HGV amendments', () => {
			test.use({ vehicleType: 'hgv' });
			test('amends PASS to FAIL to PASS, preserving the certificate and both historical decisions', async ({
				page,
				group5,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(group5.builder.build());
				const versions = [original];
				const pages = new PageFactory(page);
				for (const result of [TestResults.FAIL, TestResults.PASS]) {
					if (result === TestResults.FAIL) group5.builder.fail();
					else group5.builder.pass();
					const expected = group5.builder
						.withReason(`Correct group 5 decision to ${result.toUpperCase()}`)
						.withNotes(`Approval reviewed for ${result.toUpperCase()}`)
						.build();
					await openTechnicalRecord(pages, group5.record);
					await viewContingencyTest(pages, group5.testType.name);
					await startTestAmendment(pages);
					await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
					await pages.amendTestResultPage.test.open();
					await expect(pages.amendTestResultPage.test.fields.testResult.locator.getByRole('radio')).toHaveCount(2);
					await pages.amendTestResultPage.test.fill({
						testResult: result,
						certificateNumber: expected.testTypes[0].certificateNumber,
						testExpiryDate: expected.testTypes[0].testExpiryDate,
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
						await verifyDeskBasedGroup5Test(pages, expected, saved);
					}
					expect(saved.testHistory).toHaveLength(versions.length);
					for (const version of versions) {
						const historical = saved.testHistory?.find((item) => item.createdAt === version.createdAt);
						if (!historical) throw new Error('Every previous HGV approval decision must remain in history.');
						expect(historical.testTypes).toEqual(version.testTypes);
					}
					const historical = saved.testHistory?.find((item) => item.createdAt === original.createdAt);
					if (!historical) throw new Error('The original HGV approval must remain in history.');
					await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
					await expect(pages.viewTestResultPage.result).toHaveText(/^pass$/i);
					await pages.viewTestResultPage.accordions.open();
					await verifyContingencyTest(pages, original, []);
					await verifyDeskBasedGroup5Test(pages, original, historical);
					versions.push(saved);
				}
			});

			test('cancels a submitted HGV approval while preserving the original PASS', async ({
				page,
				group5,
				testResultsApi,
			}) => {
				const original = await testResultsApi.create(group5.builder.build());
				const pages = new PageFactory(page);
				await openTechnicalRecord(pages, group5.record);
				await viewContingencyTest(pages, group5.testType.name);
				await pages.viewTestResultPage.cancelTestButton.click();
				const reason = 'Approval submitted against the wrong vehicle';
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
				await verifyDeskBasedGroup5Test(pages, original, saved);
			});
		});

		test.describe('LGV failure and required data', () => {
			test.use({ vehicleType: 'lgv' });
			test('creates FAIL then amends to PASS and retains the original result', async ({
				page,
				group5,
				testResultsApi,
			}) => {
				const expected = group5.builder.fail().build();
				const pages = new PageFactory(page);
				await selectGroup5Test(pages, group5.record, group5.testType);
				await fillDeskBasedGroup5Test(pages, expected);
				await submitContingencyTest(pages, 'POST');
				const original = await verifySavedGroup5Test(pages, expected, group5.testType, testResultsApi);
				const amended = group5.builder
					.pass()
					.withReason('Correct the LGV approval decision')
					.withNotes('LGV approval supporting evidence reviewed')
					.build();
				await startTestAmendment(pages);
				await expect(pages.amendTestResultPage.abandonButton.locator).toBeHidden();
				await fillDeskBasedGroup5Test(pages, amended);
				await submitAndVerifyGroup5Amendment(pages, amended, original, group5.testType, testResultsApi);
			});

			test('requires a certificate, both timestamps and a creation reason', async ({ page, group5 }) => {
				const expected = group5.builder.build();
				const pages = new PageFactory(page);
				await selectGroup5Test(pages, group5.record, group5.testType);
				await fillDeskBasedGroup5Test(pages, expected);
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
				]) {
					await expect(pages.createTestResultPage.errorSummary).toContainText(message);
				}
			});

			test('rejects a non-alphanumeric certificate', async ({ page, group5 }) => {
				const expected = group5.builder.build();
				const pages = new PageFactory(page);
				await selectGroup5Test(pages, group5.record, group5.testType);
				await fillDeskBasedGroup5Test(pages, expected);
				await pages.createTestResultPage.test.fill({ certificateNumber: 'DBA-123!' });
				await pages.createTestResultPage.reviewButton.click();
				await expect(pages.createTestResultPage.errorSummary).toContainText('Certificate number must be alphanumeric');
			});
		});
	}
);

async function submitAndVerifyGroup5Amendment(
	pages: PageFactory,
	expected: TestResultSchema,
	original: TestResultSchema,
	testType: Group5TestType,
	testResultsApi: TestResultsApi
): Promise<void> {
	await submitContingencyTest(pages, 'PUT');
	const saved = await testResultsApi.get(original.systemNumber, original.testResultId);
	for (const reload of [false, true]) {
		if (reload) await pages.page.reload();
		await pages.viewTestResultPage.accordions.open();
		await verifyContingencyTest(pages, expected, [expected.reasonForCreation ?? '', original.reasonForCreation ?? '']);
		await verifyDeskBasedGroup5Test(pages, expected, saved);
	}
	expect(saved.testHistory).toHaveLength(1);
	expect(saved.testHistory?.[0].testTypes).toEqual(original.testTypes);
	await pages.viewTestResultPage.historyRows.last().getByRole('link', { name: 'View', exact: true }).click();
	await expect(pages.viewTestResultPage.result).toHaveText(/^fail$/i);
	await pages.viewTestResultPage.accordions.open();
	await verifyContingencyTest(pages, original, []);
	const historical = saved.testHistory?.[0];
	if (!historical) throw new Error('The original LGV approval must remain in history.');
	await verifyDeskBasedGroup5Test(pages, original, historical);
	expect(saved.testTypes[0].testTypeId).toBe(testType.id);
}
