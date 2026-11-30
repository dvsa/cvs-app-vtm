import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { PageFactory } from '../../../page-objects/page.factory';
import { fillContingencyTest } from '../contingency-test.workflow';
import { addCustomDefect } from './add-custom-defect.workflow';

export async function fillCustomDefectTest(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	for (const defect of type.customDefects ?? []) await addCustomDefect(pages, defect);
	await fillContingencyTest(pages, expected, {
		secondaryCertificateNumber: type.secondaryCertificateNumber,
		prohibitionIssued: type.prohibitionIssued,
		testResult: type.testResult === TestResults.ABANDONED ? TestResults.PASS : type.testResult,
	});
}

export async function verifyCustomDefectTest(
	pages: PageFactory,
	expected: TestResultSchema,
	saved: TestResultSchema
): Promise<void> {
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(saved).toMatchObject({
		systemNumber: expected.systemNumber,
		vin: expected.vin,
		vehicleType: expected.vehicleType,
		countryOfRegistration: expected.countryOfRegistration,
		euVehicleCategory: expected.euVehicleCategory,
		odometerReading: expected.odometerReading,
		odometerReadingUnits: expected.odometerReadingUnits,
		contingencyTestNumber: expected.contingencyTestNumber,
	});
	expect(actual).toMatchObject({
		testTypeId: type.testTypeId,
		testResult: type.testResult,
		prohibitionIssued: type.prohibitionIssued,
		testTypeStartTimestamp: type.testTypeStartTimestamp,
		testTypeEndTimestamp: type.testTypeEndTimestamp,
		additionalNotesRecorded: type.additionalNotesRecorded,
	});
	expect(actual.customDefects ?? []).toEqual(type.customDefects ?? []);
	if (type.testResult === TestResults.ABANDONED) {
		expect(actual.reasonForAbandoning).toBe(type.reasonForAbandoning);
		expect(actual.additionalCommentsForAbandon).toBe(type.additionalCommentsForAbandon);
	}
	const view = pages.viewTestResultPage;
	await expect(view.odometerReading).toHaveText(`${expected.odometerReading?.toLocaleString('en-GB')} km`);
	await expect(view.customDefects.defectRows).toHaveCount(type.customDefects?.length ?? 0);
	for (const [index, defect] of (type.customDefects ?? []).entries()) {
		const row = view.customDefects.defectRows.nth(index);
		await expect(row).toContainText(defect.referenceNumber ?? '');
		await expect(row).toContainText(defect.defectName ?? '');
		await expect(row).toContainText(defect.defectNotes ?? '');
	}
}

export async function verifySeatbeltCheck(
	pages: PageFactory,
	expected: TestResultSchema,
	saved: TestResultSchema
): Promise<void> {
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	const view = pages.viewTestResultPage;
	expect(actual.seatbeltInstallationCheckDate).toBe(type.seatbeltInstallationCheckDate);
	await expect(view.value('seatbeltInstallationCheckDate')).toHaveText(
		type.seatbeltInstallationCheckDate ? 'Yes' : 'No'
	);
	expect(actual.numberOfSeatbeltsFitted).toBe(type.numberOfSeatbeltsFitted);
	expect(actual.lastSeatbeltInstallationCheckDate?.slice(0, 10)).toBe(
		type.lastSeatbeltInstallationCheckDate?.slice(0, 10)
	);
	if (type.seatbeltInstallationCheckDate) {
		await expect(view.value('numberOfSeatbeltsFitted')).toHaveText(String(type.numberOfSeatbeltsFitted));
		const [year, month, day] = (type.lastSeatbeltInstallationCheckDate ?? '').slice(0, 10).split('-');
		await expect(view.value('lastSeatbeltInstallationCheckDate')).toHaveText(`${day}/${month}/${year}`);
	}
}
