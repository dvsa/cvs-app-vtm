import { VehicleLoadStatusType } from '@dvsa/cvs-type-definitions/types/v1/enums/vehicleLoadStatus.enum.js';
import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { DefectBasedTestBuilder } from './defect-based-test.builder';

export class AnnualFirstTestBuilder extends DefectBasedTestBuilder {
	constructor(
		vehicle: TechRecordType<'hgv' | 'trl', 'put'>,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string; centralDocs: boolean; loadStatus: boolean }
	) {
		super(vehicle, reference, visit, testType);
		this.record.testTypes[0].prohibitionIssued = null;
		if (testType.centralDocs) this.record.testTypes[0].centralDocs = { issueRequired: false, reasonsForIssue: [] };
		if (testType.loadStatus) this.withLoadStatus({ vehicleLoadStatus: VehicleLoadStatusType.FULLY_LADEN });
		this.withReason('Group 9/10 annual and first test contingency regression').withNotes('Group 9/10 regression');
	}

	withLoadStatus(loadStatus: NonNullable<TestResultSchema['testTypes'][number]['loadStatus']>): this {
		this.record.testTypes[0].loadStatus = structuredClone(loadStatus);
		return this;
	}

	documentsIssuedCentrally(required = true): this {
		if (!this.record.testTypes[0].centralDocs) throw new Error('Only first tests offer central document issue.');
		this.record.testTypes[0].centralDocs.issueRequired = required;
		return required ? this.withNotes('First test documents must be issued centrally') : this;
	}
}
