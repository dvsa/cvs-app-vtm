import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder, type ContingencyVehicle } from './contingency-test.builder';

export class DeskBasedTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.record.typeOfTest = TypeOfTest.DESK_BASED;
		delete this.record.contingencyTestNumber;
		this.withReason('Test conducted');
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
	}
}
