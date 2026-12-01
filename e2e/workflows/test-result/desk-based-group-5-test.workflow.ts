import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { PageFactory } from '../../page-objects/page.factory';
import { fillDeskBasedTest, verifyDeskBasedTest } from './desk-based-test.workflow';

export function hasEnteredGroup5Timestamps(expected: TestResultSchema): boolean {
	return expected.vehicleType === 'lgv';
}

export async function fillDeskBasedGroup5Test(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	const entered = hasEnteredGroup5Timestamps(expected);
	await fillDeskBasedTest(
		pages,
		expected,
		entered
			? {
					testResult: type.testResult,
					certificateNumber: type.certificateNumber,
					testTypeStartTimestamp: type.testTypeStartTimestamp,
					testTypeEndTimestamp: type.testTypeEndTimestamp,
					testExpiryDate: type.testExpiryDate,
				}
			: {
					certificateNumber: type.certificateNumber,
					testExpiryDate: type.testExpiryDate,
				}
	);
	if (entered)
		await pages.createTestResultPage.reasonForCreation.fill({ reasonForCreation: expected.reasonForCreation });
}

export async function verifyDeskBasedGroup5Test(
	pages: PageFactory,
	expected: TestResultSchema,
	saved: TestResultSchema
): Promise<void> {
	await verifyDeskBasedTest(pages, expected, saved, hasEnteredGroup5Timestamps(expected) ? 'entered' : 'automatic');
	const type = expected.testTypes[0];
	const actual = saved.testTypes[0];
	expect(actual.certificateNumber).toBe(type.certificateNumber);
	expect(actual.testExpiryDate?.slice(0, 10) ?? null).toBe(type.testExpiryDate?.slice(0, 10) ?? null);
	await expect(pages.viewTestResultPage.value('certificateNumber')).toHaveText(type.certificateNumber ?? '');
	const expiryDate = actual.testExpiryDate?.slice(0, 10);
	if (expiryDate) {
		await expect(pages.viewTestResultPage.value('testExpiryDate')).toHaveText(
			expiryDate.split('-').reverse().join('/')
		);
	} else {
		await expect(pages.viewTestResultPage.value('testExpiryDate')).toBeHidden();
	}
	expect(actual.testAnniversaryDate ?? null).toBeNull();
	expect(actual.reasonForAbandoning ?? null).toBeNull();
	expect(actual.additionalCommentsForAbandon ?? null).toBeNull();
	expect(saved.odometerReading ?? null).toBe(expected.odometerReading ?? null);
	expect(saved.odometerReadingUnits ?? null).toBe(expected.odometerReadingUnits ?? null);
}
