import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import type { SectionValues } from '../../../components/section.component';
import type { PageFactory } from '../../../page-objects/page.factory';
import type { TestSection } from '../../../page-objects/test-result/sections/test.section';
import { fillContingencyTest } from '../contingency-test.workflow';
import { addRequiredStandard } from './add-required-standard.workflow';

export async function fillRequiredStandardTest(
	pages: PageFactory,
	expected: TestResultSchema,
	testFields: Partial<SectionValues<TestSection['fields']>> = {}
): Promise<void> {
	const type = expected.testTypes[0];
	await pages.createTestResultPage.vehicle.fill({ euVehicleCategory: expected.euVehicleCategory });
	for (const standard of type.requiredStandards ?? []) await addRequiredStandard(pages, standard);
	await fillContingencyTest(pages, expected, {
		certificateNumber: type.certificateNumber,
		prohibitionIssued: type.prohibitionIssued,
		...testFields,
	});
}

export async function verifyRequiredStandardTest(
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
	});
	expect(actual).toMatchObject({
		testTypeId: type.testTypeId,
		testResult: type.testResult,
		prohibitionIssued: type.prohibitionIssued,
		additionalNotesRecorded: type.additionalNotesRecorded,
		testTypeStartTimestamp: type.testTypeStartTimestamp,
		testTypeEndTimestamp: type.testTypeEndTimestamp,
	});
	expect(actual.requiredStandards ?? []).toEqual(type.requiredStandards ?? []);
	const section = pages.viewTestResultPage.requiredStandards;
	await expect(section.requiredStandardLinks).toHaveCount(type.requiredStandards?.length ?? 0);
	for (const standard of type.requiredStandards ?? []) {
		const row = section.content.getByRole('row').filter({
			has: pages.page.getByRole('link', { name: standard.refCalculation, exact: true }),
		});
		await expect(row).toContainText(standard.requiredStandard ?? '');
		await expect(row.locator('app-tag')).toHaveText(standard.prs ? 'Yes' : 'No');
	}
}
