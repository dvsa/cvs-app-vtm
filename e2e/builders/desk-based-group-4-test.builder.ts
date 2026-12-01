import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { DeskBasedTestBuilder } from './desk-based-test.builder';

export class DeskBasedGroup4TestBuilder extends DeskBasedTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.withNotes('Desk-based group 4 regression').pass();
		if (['lgv', 'car', 'motorcycle'].includes(this.record.vehicleType)) {
			const end = new Date();
			end.setUTCDate(end.getUTCDate() - 1);
			end.setUTCSeconds(0, 0);
			this.record.testEndTimestamp = end.toISOString();
			this.record.testStartTimestamp = new Date(end.getTime() - 20 * 60_000).toISOString();
			this.record.testTypes[0].testTypeStartTimestamp = this.record.testStartTimestamp;
			this.record.testTypes[0].testTypeEndTimestamp = this.record.testEndTimestamp;
		}
	}

	pass(): this {
		const type = this.record.testTypes[0];
		type.testResult = TestResults.PASS;
		if (['lgv', 'car', 'motorcycle'].includes(this.record.vehicleType)) {
			type.certificateNumber = `DBA${randomInt(10_000, 100_000)}`;
		} else if (this.record.vehicleType === 'psv') {
			type.secondaryCertificateNumber = `TMP${randomInt(10_000, 100_000)}`;
			type.testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		}
		return this;
	}

	withoutOptionalDetails(): this {
		this.record.odometerReading = null;
		this.record.odometerReadingUnits = null;
		this.record.testTypes[0].secondaryCertificateNumber = null;
		delete this.record.testTypes[0].testExpiryDate;
		return this;
	}
}
