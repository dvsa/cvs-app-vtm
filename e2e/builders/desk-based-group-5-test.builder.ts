import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { DeskBasedTestBuilder } from './desk-based-test.builder';

export class DeskBasedGroup5TestBuilder extends DeskBasedTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		if (vehicle.techRecord_vehicleType === 'lgv') {
			const end = dayjs().subtract(1, 'day').hour(10).minute(30).second(0).millisecond(0);
			const start = end.subtract(15, 'minute');
			this.record.testStartTimestamp = start.toISOString();
			this.record.testEndTimestamp = end.toISOString();
			this.record.testTypes[0].testTypeStartTimestamp = start.toISOString();
			this.record.testTypes[0].testTypeEndTimestamp = end.toISOString();
			this.withReason('Desk-based approval supporting evidence');
		}
		this.withNotes('Desk-based group 5 regression').pass();
	}

	pass(): this {
		const type = this.record.testTypes[0];
		type.testResult = TestResults.PASS;
		type.certificateNumber = `DBA${randomInt(10_000, 100_000)}`;
		type.testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		return this;
	}

	withoutOptionalExpiry(): this {
		delete this.record.testTypes[0].testExpiryDate;
		return this;
	}
}
