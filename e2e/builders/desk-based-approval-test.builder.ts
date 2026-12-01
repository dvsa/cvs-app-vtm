import { randomInt } from 'node:crypto';
import { OdometerReadingUnits } from '@dvsa/cvs-type-definitions/types/v1/enums/odometerReadingUnits.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { DeskBasedTestBuilder } from './desk-based-test.builder';

export class DeskBasedApprovalTestBuilder extends DeskBasedTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.withNotes('Desk-based approval regression').pass();
		if (vehicle.techRecord_vehicleType === 'hgv') {
			this.record.odometerReading = 0;
			this.record.odometerReadingUnits = OdometerReadingUnits.MILES;
		}
	}

	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		this.record.testTypes[0].certificateNumber = `DBA${randomInt(10_000, 100_000)}`;
		return this;
	}

	withoutOptionalOdometer(): this {
		this.record.odometerReading = null;
		this.record.odometerReadingUnits = null;
		return this;
	}
}
