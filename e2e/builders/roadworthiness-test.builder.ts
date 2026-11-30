import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { DefectBasedTestBuilder } from './defect-based-test.builder';

export class RoadworthinessTestBuilder extends DefectBasedTestBuilder {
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
}
