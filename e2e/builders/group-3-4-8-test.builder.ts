import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder, type ContingencyVehicle } from './contingency-test.builder';

export class Group348TestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.withReason('Group 3/4/8 contingency test regression').withNotes('Group 3/4/8 contingency regression');
	}
}
