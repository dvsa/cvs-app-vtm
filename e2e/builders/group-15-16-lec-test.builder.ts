import { randomInt } from 'node:crypto';
import { EmissionStandards } from '@dvsa/cvs-type-definitions/types/v1/enums/emissionStandard.enum.js';
import { FuelType } from '@dvsa/cvs-type-definitions/types/v1/enums/fuelType.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { ContingencyTestBuilder } from './contingency-test.builder';

export class Group1516LecTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		const type = this.record.testTypes[0];
		type.certificateNumber = String(randomInt(10_000_000, 100_000_000));
		type.testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		type.emissionStandard = EmissionStandards.EUROVI;
		type.smokeTestKLimitApplied = '1.234';
		type.fuelType = FuelType.DIESEL;
		type.modType = { code: 'p', description: 'particulate trap' };
		type.modificationTypeUsed = null;
		type.particulateTrapFitted = 'Approved exhaust particulate trap';
		type.particulateTrapSerialNumber = 'TRAP12345';
		this.withReason('Group 15/16 LEC regression').withNotes('Group 15/16 LEC regression');
	}

	override fail(): this {
		super.fail();
		const type = this.record.testTypes[0];
		delete type.testExpiryDate;
		delete type.emissionStandard;
		delete type.smokeTestKLimitApplied;
		delete type.fuelType;
		type.modType = null;
		type.modificationTypeUsed = null;
		type.particulateTrapFitted = null;
		type.particulateTrapSerialNumber = null;
		return this;
	}

	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		return this;
	}
}
