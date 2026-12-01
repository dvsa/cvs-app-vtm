import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { PageFactory } from '../../page-objects/page.factory';
import { fillDeskBasedTest } from './desk-based-test.workflow';

export async function fillDeskBasedAppealTest(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const type = expected.testTypes[0];
	await fillDeskBasedTest(
		pages,
		expected,
		expected.vehicleType === 'psv'
			? { certificateNumber: type.certificateNumber, testExpiryDate: type.testExpiryDate }
			: {}
	);
}
