import { TypeOfTest } from '@dvsa/cvs-type-definitions/types/v1/enums/typeOfTest.enum.js';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import type { ContingencyVehicle } from './contingency-test.builder';
import { DefectBasedTestBuilder } from './defect-based-test.builder';

export class Group1214TestBuilder extends DefectBasedTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string; typeOfTest?: string }
	) {
		super(vehicle, reference, visit, testType);
		this.record.testTypes[0].prohibitionIssued = null;
		if (testType.typeOfTest === TypeOfTest.COMPLETION) {
			this.record.typeOfTest = TypeOfTest.COMPLETION;
			delete this.record.contingencyTestNumber;
			this.record.testTypes[0].seatbeltInstallationCheckDate = true;
			this.record.testTypes[0].numberOfSeatbeltsFitted = 30;
			this.record.testTypes[0].lastSeatbeltInstallationCheckDate = this.record.testStartTimestamp;
		}
		this.withReason('Group 12/14 prohibition clearance regression').withNotes(
			'Group 12/14 prohibition clearance regression'
		);
	}
}
