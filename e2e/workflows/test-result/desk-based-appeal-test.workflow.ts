import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { PageFactory } from '../../page-objects/page.factory';

export async function fillDeskBasedAppealTest(pages: PageFactory, expected: TestResultSchema): Promise<void> {
	const form = pages.createTestResultPage;
	const type = expected.testTypes[0];
	await form.vehicle.fill({
		countryOfRegistration: 'Great Britain and Northern Ireland - GB',
		euVehicleCategory: expected.euVehicleCategory,
		odometerReading: expected.odometerReading,
		odometerReadingUnits: expected.odometerReadingUnits,
	});
	if (expected.vehicleType === 'psv') {
		await form.test.fill({
			certificateNumber: type.certificateNumber,
			testExpiryDate: type.testExpiryDate,
		});
	}
	await form.visit.fill({
		testStationPNumber: `${expected.testStationName} - ${expected.testStationPNumber}`,
		testerStaffId: expected.testerName,
	});
	await form.notes.fill({ additionalNotesRecorded: type.additionalNotesRecorded });
}
