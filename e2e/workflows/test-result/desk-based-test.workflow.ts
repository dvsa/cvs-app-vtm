import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { SectionValues } from '../../components/section.component';
import type { PageFactory } from '../../page-objects/page.factory';
import type { TestSection } from '../../page-objects/test-result/sections/test.section';

export async function fillDeskBasedTest(
	pages: PageFactory,
	expected: TestResultSchema,
	testFields: Partial<SectionValues<TestSection['fields']>> = {}
): Promise<void> {
	const form = pages.createTestResultPage;
	await form.vehicle.fill({
		countryOfRegistration: 'Great Britain and Northern Ireland - GB',
		euVehicleCategory: expected.euVehicleCategory,
		odometerReading: expected.odometerReading,
		odometerReadingUnits: expected.odometerReadingUnits,
	});
	if (Object.keys(testFields).length) await form.test.fill(testFields);
	await form.visit.fill({
		testStationPNumber: `${expected.testStationName} - ${expected.testStationPNumber}`,
		testerStaffId: expected.testerName,
	});
	await form.notes.fill({ additionalNotesRecorded: expected.testTypes[0].additionalNotesRecorded });
}

export async function verifyDeskBasedTest(
	pages: PageFactory,
	expected: TestResultSchema,
	saved: TestResultSchema,
	timestamps: 'automatic' | 'entered' = 'automatic'
): Promise<void> {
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
	expect(actual.defects ?? []).toEqual([]);
	expect(actual.customDefects ?? []).toEqual([]);
	expect(actual.requiredStandards ?? []).toEqual([]);
	expect(Number.isFinite(Date.parse(saved.testStartTimestamp))).toBe(true);
	if (timestamps === 'automatic') {
		expect(saved.testEndTimestamp).toBe(saved.testStartTimestamp);
	} else {
		// Date/time controls expose minutes but retain their initial seconds.
		expect(saved.testStartTimestamp.slice(0, 16)).toBe(expected.testStartTimestamp.slice(0, 16));
		expect(saved.testEndTimestamp.slice(0, 16)).toBe(expected.testEndTimestamp.slice(0, 16));
	}
	expect(actual.testTypeStartTimestamp).toBe(saved.testStartTimestamp);
	expect(actual.testTypeEndTimestamp).toBe(saved.testEndTimestamp);
	await expect(pages.viewTestResultPage.value('prohibitionIssued')).toBeHidden();
	for (const field of ['testTypeStartTimestamp', 'testTypeEndTimestamp'] as const) {
		if (timestamps === 'automatic') {
			await expect(pages.viewTestResultPage.value(field)).toBeHidden();
		} else {
			const date = type[field];
			if (!date) throw new Error('Entered desk-based timestamps must be supplied in the expected result.');
			const formatted = `${date.slice(0, 10).split('-').reverse().join('/')} ${date.slice(11, 16)}`;
			await expect(pages.viewTestResultPage.value(field)).toHaveText(formatted);
		}
	}
}
