import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder, type ContingencyVehicle } from './contingency-test.builder';

export class DeskBasedAppealTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.record.typeOfTest = TypeOfTest.DESK_BASED;
		delete this.record.contingencyTestNumber;
		this.withReason('Test conducted').withNotes('Desk-based annual appeal regression');
		const now = new Date().toISOString();
		this.record.testStartTimestamp = now;
		this.record.testEndTimestamp = now;
		this.record.testTypes[0].testTypeStartTimestamp = now;
		this.record.testTypes[0].testTypeEndTimestamp = now;
		this.record.testTypes[0].prohibitionIssued = null;
		if (vehicle.techRecord_vehicleType === 'hgv') {
			this.record.odometerReading = null;
			this.record.odometerReadingUnits = null;
		}
		this.pass();
	}

	pass(): this {
		const type = this.record.testTypes[0];
		type.testResult = TestResults.PASS;
		if (this.record.vehicleType === 'psv') {
			type.certificateNumber = String(randomInt(10_000_000, 100_000_000));
			type.testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		}
		return this;
	}

	withoutOptionalDetails(): this {
		delete this.record.odometerReading;
		delete this.record.odometerReadingUnits;
		delete this.record.testTypes[0].testExpiryDate;
		return this;
	}
}
