import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder } from './contingency-test.builder';
import { registrationPlateDefect, trailerCouplingDefect } from './helpers/test-defects';

export class RoadworthinessTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: TechRecordType<'hgv' | 'trl', 'put'>,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string; code: string }
	) {
		super(vehicle, reference, visit, testType);
		this.record.testTypes[0].testCode = testType.code.toLowerCase();
		this.record.testTypes[0].prohibitionIssued = null;
		this.withWeights(
			vehicle.techRecord_vehicleType === 'hgv'
				? { designGrossVehicleWeight: 18000, designGrossTrainWeight: 36000 }
				: { designGrossVehicleWeight: 18000, designGrossAxleWeight: 16000 }
		);
		this.withReason('Group 6/11 roadworthiness contingency regression').withNotes('Group 6/11 contingency regression');
	}

	withWeights(weights: NonNullable<TestResultSchema['weights']>): this {
		this.record.weights = structuredClone(weights);
		return this;
	}

	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		this.record.testTypes[0].defects = [];
		return this;
	}

	override fail(): this {
		super.fail();
		this.record.testTypes[0].defects = [
			this.record.vehicleType === 'trl' ? trailerCouplingDefect() : registrationPlateDefect(),
		];
		return this;
	}

	prs(): this {
		this.record.testTypes[0].testResult = TestResults.PRS;
		this.record.testTypes[0].defects = [
			this.record.vehicleType === 'trl' ? trailerCouplingDefect(true) : registrationPlateDefect(true),
		];
		return this;
	}
}
