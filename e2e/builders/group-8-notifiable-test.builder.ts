import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { ContingencyTestBuilder } from './contingency-test.builder';

export class Group8NotifiableTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.record.testTypes[0].prohibitionIssued = false;
		this.record.testTypes[0].centralDocs = { issueRequired: false, reasonsForIssue: [] };
		this.withReason('Group 8 notifiable alteration regression').withNotes('Group 8 notifiable alteration regression');
	}
}
