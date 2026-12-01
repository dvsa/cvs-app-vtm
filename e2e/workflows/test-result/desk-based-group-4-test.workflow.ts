import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { PageFactory } from '../../page-objects/page.factory';
import { fillDeskBasedTest, verifyDeskBasedTest } from './desk-based-test.workflow';

export function hasEnteredDeskBasedDates(expected: TestResultSchema): boolean {
	return ['lgv', 'car', 'motorcycle'].includes(expected.vehicleType);
}

export async function fillDeskBasedGroup4Test(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	const entered = hasEnteredDeskBasedDates(expected);
	await fillDeskBasedTest(
		pages,
		expected,
		entered
			? {
					testResult: type.testResult,
					certificateNumber: type.certificateNumber,
					testTypeStartTimestamp: type.testTypeStartTimestamp,
					testTypeEndTimestamp: type.testTypeEndTimestamp,
				}
			: expected.vehicleType === 'psv'
				? { secondaryCertificateNumber: type.secondaryCertificateNumber, testExpiryDate: type.testExpiryDate }
				: {}
	);
	if (entered)
		await pages.createTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
}

export async function verifyDeskBasedGroup4Test(
	pages: PageFactory,
	expected: TestResultSchema,
	saved: TestResultSchema
): Promise<void> {
	const entered = hasEnteredDeskBasedDates(expected);
	await verifyDeskBasedTest(pages, expected, saved, entered ? 'entered' : 'automatic');
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	for (const field of ['certificateNumber', 'secondaryCertificateNumber'] as const) {
		expect(actual[field] ?? null).toBe(type[field] ?? null);
		if (type[field]) await expect(pages.viewTestResultPage.value(field)).toHaveText(type[field]);
		else if (expected.vehicleType !== 'psv') await expect(pages.viewTestResultPage.value(field)).toBeHidden();
	}
	expect(actual.testExpiryDate?.slice(0, 10) ?? null).toBe(type.testExpiryDate?.slice(0, 10) ?? null);
	if (type.testAnniversaryDate)
		expect(actual.testAnniversaryDate?.slice(0, 10)).toBe(type.testAnniversaryDate.slice(0, 10));
	for (const field of ['testExpiryDate', 'testAnniversaryDate'] as const) {
		if (expected.vehicleType === 'psv') {
			const date = actual[field]?.slice(0, 10);
			if (date) await expect(pages.viewTestResultPage.value(field)).toHaveText(date.split('-').reverse().join('/'));
		} else {
			expect(actual[field] ?? null).toBeNull();
			await expect(pages.viewTestResultPage.value(field)).toBeHidden();
		}
	}
	expect(saved.odometerReading ?? null).toBe(expected.odometerReading ?? null);
	expect(saved.odometerReadingUnits ?? null).toBe(expected.odometerReadingUnits ?? null);
}
