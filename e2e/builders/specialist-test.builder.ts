import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { SpecialistCustomDefectsSchemaPut } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder, type ContingencyVehicle } from './contingency-test.builder';

export class SpecialistTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: ContingencyVehicle,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.withReason('Specialist group 1 contingency regression').withNotes('Specialist group 1 contingency regression');
		this.pass();
	}

	pass(): this {
		const type = this.record.testTypes[0];
		type.testResult = TestResults.PASS;
		delete type.requiredStandards;
		type.reapplicationDate = null;
		type.certificateNumber = String(randomInt(10_000_000, 100_000_000));
		type.centralDocs = { issueRequired: false, reasonsForIssue: [] };
		return this;
	}

	withRequiredStandards(standards: SpecialistCustomDefectsSchemaPut[]): this {
		if (!standards.length) return this.pass();
		const type = this.record.testTypes[0];
		type.requiredStandards = structuredClone(standards);
		type.testResult = standards.every((standard) => standard.prs) ? TestResults.PRS : TestResults.FAIL;
		type.reapplicationDate =
			type.testResult === TestResults.FAIL ? dayjs().add(1, 'month').startOf('day').toISOString() : null;
		if (type.testResult === TestResults.FAIL) {
			type.certificateNumber = null;
			type.centralDocs = { issueRequired: false, reasonsForIssue: [] };
		} else if (!type.certificateNumber && !type.centralDocs?.issueRequired) {
			type.certificateNumber = String(randomInt(10_000_000, 100_000_000));
		}
		return this;
	}

	documentsIssuedCentrally(): this {
		const type = this.record.testTypes[0];
		type.centralDocs = { issueRequired: true, reasonsForIssue: [] };
		if (this.record.vehicleType !== 'hgv' && this.record.vehicleType !== 'trl') type.certificateNumber = null;
		return this.withNotes('Specialist certificate requires central document issue');
	}

	override abandoned(): this {
		super.abandoned();
		const type = this.record.testTypes[0];
		type.reasonForAbandoning = type.testTypeName?.includes('MSVA')
			? 'A load or items on the vehicle are not secured or removed as requested.'
			: 'Items on the vehicle/trailer have not been removed or secured as required by the examiner.';
		type.additionalCommentsForAbandon = 'Presenter unable to remove items obstructing the examination';
		type.reapplicationDate = null;
		return this;
	}
}
