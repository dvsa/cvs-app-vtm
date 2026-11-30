import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { CreatedTechnicalRecord } from '../../api/technical-records.api';
import { type SectionValues, waitForLegacyFormUpdate } from '../../components/section.component';
import type { PageFactory } from '../../page-objects/page.factory';
import type { TestSection } from '../../page-objects/test-result/sections/test.section';
import { openTechnicalRecord } from '../technical-record/open-technical-record.workflow';
import { addDefect } from './defects/add-defect.workflow';

export async function startContingencyTest(
	pages: PageFactory,
	record: CreatedTechnicalRecord,
	taxonomy: readonly string[]
): Promise<void> {
	await openTechnicalRecord(pages, record);
	await pages.viewTechnicalRecordPage.testRecordsSection.open();
	await pages.viewTechnicalRecordPage.createTestButton.click();
	await pages.chooseTestTypePage.select(taxonomy);
	await expect(pages.createTestResultPage.reviewButton.locator).toBeVisible();
}

export async function fillContingencyTest(
	pages: PageFactory,
	record: TestResultSchema,
	testFields: Partial<SectionValues<TestSection['fields']>> = {}
): Promise<void> {
	const form = pages.createTestResultPage;
	const type = record.testTypes[0];
	for (const defect of type.defects) await addDefect(pages, defect);
	await form.vehicle.fill({
		countryOfRegistration: 'Great Britain and Northern Ireland - GB',
		euVehicleCategory: record.euVehicleCategory,
		odometerReading: record.odometerReading,
		odometerReadingUnits: record.odometerReadingUnits,
	});
	await form.test.fill({
		contingencyTestNumber: record.contingencyTestNumber,
		testTypeStartTimestamp: type.testTypeStartTimestamp,
		testTypeEndTimestamp: type.testTypeEndTimestamp,
		...testFields,
	});
	if (type.seatbeltInstallationCheckDate != null) {
		await form.seatbelts.fill({
			seatbeltInstallationCheckDate: type.seatbeltInstallationCheckDate,
			numberOfSeatbeltsFitted: type.numberOfSeatbeltsFitted,
			lastSeatbeltInstallationCheckDate: type.lastSeatbeltInstallationCheckDate,
		});
	}
	if (record.weights) {
		await form.weights.fill({
			designGrossVehicleWeight: record.weights.designGrossVehicleWeight,
			designGrossTrainWeight: record.weights.designGrossTrainWeight,
			designGrossAxleWeight: record.weights.designGrossAxleWeight,
		});
	}
	await form.visit.fill({
		testStationPNumber: `${record.testStationName} - ${record.testStationPNumber}`,
		testerStaffId: record.testerName,
	});
	await form.notes.fill({ additionalNotesRecorded: type.additionalNotesRecorded });
	await form.reasonForCreation.fill({ reasonForCreation: record.reasonForCreation });
}

export async function submitContingencyTest(pages: PageFactory, method: 'POST' | 'PUT'): Promise<void> {
	await pages.createTestResultPage.reviewButton.click();
	await expect(pages.page.getByText('Check your answers before submitting the test', { exact: true })).toBeVisible();
	await submitContingencyChange(pages, method, () => pages.createTestResultPage.submitButton.click());
}

export async function abandonContingencyTest(pages: PageFactory, record: TestResultSchema): Promise<void> {
	await pages.createTestResultPage.abandonButton.click();
	const abandon = pages.abandonTestPage;
	await expect(abandon.submitButton).toBeVisible();
	const type = record.testTypes[0];
	if (!type.reasonForAbandoning || !type.additionalCommentsForAbandon) {
		throw new Error('Abandonment scenario requires a reason and notes.');
	}
	await abandon.reasons.fill([type.reasonForAbandoning]);
	await waitForLegacyFormUpdate(abandon.reasons.locator);
	await abandon.notes.fill(type.additionalCommentsForAbandon);
	await waitForLegacyFormUpdate(abandon.notes.locator);
	await submitContingencyChange(pages, 'POST', () => abandon.submitButton.click());
}

async function submitContingencyChange(pages: PageFactory, method: 'POST' | 'PUT', submit: () => Promise<void>) {
	const originalUrl = pages.page.url().split('/amend-test/')[0];
	await submitTestResult(pages, method, submit);
	if (method === 'PUT') {
		await expect(pages.page).toHaveURL(originalUrl);
		await expect(pages.viewTestResultPage.history).toBeVisible();
	} else {
		await expect(pages.viewTechnicalRecordPage.heading).toBeVisible();
	}
}

export async function submitTestResult(
	pages: PageFactory,
	method: 'POST' | 'PUT',
	submit: () => Promise<void>
): Promise<void> {
	const [response] = await Promise.all([
		pages.page.waitForResponse(
			(response) =>
				response.request().method() === method && /\/test-results(?:\/[^/?]+)?$/.test(new URL(response.url()).pathname)
		),
		submit(),
	]);
	expect(response.status(), `Submitting test result: ${await response.text()}`).toBe(method === 'POST' ? 201 : 200);
}

export async function viewContingencyTest(
	pages: PageFactory,
	testName = 'Annual test',
	headingName = testName
): Promise<void> {
	await pages.viewTechnicalRecordPage.testRecordsSection.open();
	const link = pages.viewTechnicalRecordPage.viewTestLink.filter({
		has: pages.page.getByText(testName, { exact: true }),
	});
	await expect(link).toHaveCount(1);
	await link.click();
	await expect(pages.viewTestResultPage.heading).toContainText(headingName);
	await pages.viewTestResultPage.accordions.open();
}

export async function startTestAmendment(pages: PageFactory): Promise<void> {
	await pages.viewTestResultPage.amendButton.click();
	await pages.amendTestResultPage.reason.fill(2);
	await pages.amendTestResultPage.continueButton.click();
	await expect(pages.amendTestResultPage.reviewButton.locator).toBeVisible();
}

export async function verifyContingencyTest(
	pages: PageFactory,
	expected: TestResultSchema,
	reasons: string[],
	status: TestResults | 'cancelled' | null = expected.testTypes[0].testResult,
	headingName?: string
): Promise<void> {
	const view = pages.viewTestResultPage;
	const type = expected.testTypes[0];
	if (!type.testTypeName) throw new Error('Expected test requires a test type name.');
	await expect(view.heading).toContainText(headingName ?? type.testTypeName);
	await expect(view.vin).toHaveText(expected.vin);
	const identifier = expected.trailerId ?? expected.vrm;
	if (!identifier) throw new Error('Expected test requires a vehicle identifier.');
	await expect(view.vrm).toHaveText(new RegExp(`^\\s*${identifier.replace(/ /g, '').split('').join('\\s*')}\\s*$`));
	await expect(view.result).toHaveText(new RegExp(`^\\s*${status}\\s*$`, 'i'));
	if (type.prohibitionIssued != null) {
		await expect(view.value('prohibitionIssued')).toHaveText(type.prohibitionIssued ? 'Yes' : 'No');
	} else {
		await expect(view.value('prohibitionIssued')).toBeHidden();
	}
	await expect(view.value('additionalNotesRecorded')).toHaveText(type.additionalNotesRecorded ?? '');
	await expect(view.testFacility).toContainText(expected.testStationPNumber ?? '');
	const tester = expected.testerName ?? '';
	await expect(view.value('testerName')).toHaveText(tester.charAt(0).toUpperCase() + tester.slice(1));
	await expect(view.historyRows).toHaveCount(reasons.length);
	for (const [index, reason] of reasons.entries()) {
		await expect(view.historyRows.nth(index).locator('td').first()).toHaveText(reason);
	}
	if (status === TestResults.ABANDONED) {
		if (!type.reasonForAbandoning) throw new Error('Expected abandoned test requires a reason.');
		const reason = type.reasonForAbandoning.replace(/\.+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		// Legacy checkbox views append a full stop even when the reference value already has one.
		await expect(view.value('reasonForAbandoning')).toHaveText(new RegExp(`^\\s*${reason}\\.*\\s*$`));
		await expect(view.value('additionalCommentsForAbandon')).toHaveText(type.additionalCommentsForAbandon ?? '');
	} else {
		await expect(view.value('reasonForAbandoning')).toBeHidden();
	}
	if (expected.weights) {
		for (const field of ['designGrossVehicleWeight', 'designGrossTrainWeight', 'designGrossAxleWeight'] as const) {
			const weight = expected.weights[field];
			if (weight != null) await expect(view.value(field)).toHaveText(`${weight} kg`);
		}
	}
}

export async function verifySavedContingencyTest(
	pages: PageFactory,
	expected: TestResultSchema,
	reasons = [expected.reasonForCreation ?? ''],
	status: TestResults | 'cancelled' | null = expected.testTypes[0].testResult,
	headingName?: string
): Promise<void> {
	const name = expected.testTypes[0].testTypeName;
	if (!name) throw new Error('Expected test requires a test type name.');
	await viewContingencyTest(pages, name, headingName);
	await verifyContingencyTest(pages, expected, reasons, status, headingName);
	await pages.page.reload();
	await pages.viewTestResultPage.accordions.open();
	await verifyContingencyTest(pages, expected, reasons, status, headingName);
}
