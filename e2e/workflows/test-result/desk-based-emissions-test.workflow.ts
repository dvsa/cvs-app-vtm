import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { PageFactory } from '../../page-objects/page.factory';
import { fillDeskBasedTest } from './desk-based-test.workflow';

export async function fillEmissions(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	if (typeof type.modType === 'string') throw new Error('Emissions fixtures require a structured modification type.');
	await pages.createTestResultPage.emissions.fill({
		emissionStandard: type.emissionStandard,
		smokeTestKLimitApplied: type.smokeTestKLimitApplied,
		fuelType: type.fuelType,
		modificationCode: type.modType?.code,
		modificationDescription: type.modType?.description,
		modificationTypeUsed: type.modificationTypeUsed,
		particulateTrapFitted: type.particulateTrapFitted,
		particulateTrapSerialNumber: type.particulateTrapSerialNumber,
	});
}

export async function fillDeskBasedEmissionsTest(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	await fillDeskBasedTest(pages, expected, {
		certificateNumber: expected.testTypes[0].certificateNumber,
		testExpiryDate: expected.testTypes[0].testExpiryDate,
	});
	await fillEmissions(pages, expected);
}
