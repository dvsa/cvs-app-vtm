import { randomInt } from 'node:crypto';
import { EmissionStandards } from '@dvsa/cvs-type-definitions/types/v1/enums/emissionStandard.enum.js';
import { FuelType } from '@dvsa/cvs-type-definitions/types/v1/enums/fuelType.enum.js';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { DeskBasedTestBuilder } from './desk-based-test.builder';

export type EmissionsModification = 'p' | 'm' | 'g';

export class DeskBasedEmissionsTestBuilder extends DeskBasedTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		const type = this.record.testTypes[0];
		type.emissionStandard = EmissionStandards.EUROVI;
		type.fuelType = FuelType.DIESEL;
		type.smokeTestKLimitApplied = '1.234';
		type.testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		this.withNotes('Desk-based emissions regression').pass().withModification('p');
	}

	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		this.record.testTypes[0].certificateNumber = String(randomInt(10_000_000, 100_000_000));
		return this;
	}

	withSmokeLimit(limit: string): this {
		this.record.testTypes[0].smokeTestKLimitApplied = limit;
		return this;
	}

	withModification(code: EmissionsModification): this {
		const type = this.record.testTypes[0];
		type.modType = {
			code,
			description: {
				p: 'particulate trap',
				m: 'modification or change of engine',
				g: 'gas engine',
			}[code],
		};
		type.modificationTypeUsed = code === 'p' ? null : 'Approved replacement engine';
		type.particulateTrapFitted = code === 'p' ? 'Approved exhaust particulate trap' : null;
		type.particulateTrapSerialNumber = code === 'p' ? 'TRAP12345' : null;
		type.fuelType = code === 'g' ? FuelType.GAS_CNG : FuelType.DIESEL;
		return this;
	}

	withoutOptionalDetails(): this {
		const type = this.record.testTypes[0];
		delete type.testExpiryDate;
		type.modType = null;
		type.modificationTypeUsed = null;
		type.particulateTrapFitted = null;
		type.particulateTrapSerialNumber = null;
		delete this.record.odometerReading;
		delete this.record.odometerReadingUnits;
		return this.withSmokeLimit('0');
	}
}
