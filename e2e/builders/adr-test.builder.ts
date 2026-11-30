import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder } from './contingency-test.builder';

export class AdrTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: TechRecordType<'hgv' | 'trl', 'put'>,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		if (!vehicle.techRecord_adrDetails_dangerousGoods) throw new Error('ADR tests require an ADR technical record.');
		this.record.vtg15 = { vtg15Required: false };
		this.withReason('Group 7 ADR contingency regression').withNotes('Group 7 ADR contingency regression');
		this.pass();
	}

	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		this.record.testTypes[0].testExpiryDate = dayjs().add(1, 'year').startOf('day').toISOString();
		return this.withCertificate();
	}

	withCertificate(certificateNumber = String(randomInt(10_000_000, 100_000_000))): this {
		this.record.testTypes[0].certificateNumber = certificateNumber;
		this.record.testTypes[0].centralDocs = { issueRequired: false, reasonsForIssue: [] };
		return this;
	}

	documentsIssuedCentrally(): this {
		this.record.testTypes[0].certificateNumber = null;
		this.record.testTypes[0].centralDocs = { issueRequired: true, reasonsForIssue: [] };
		return this.withNotes('ADR certificate unavailable at the test station; issue documents centrally');
	}

	override fail(): this {
		super.fail();
		this.record.testTypes[0].certificateNumber = null;
		this.record.testTypes[0].testExpiryDate = undefined;
		this.record.testTypes[0].centralDocs = { issueRequired: false, reasonsForIssue: [] };
		return this;
	}

	prs(): this {
		this.record.testTypes[0].testResult = TestResults.PRS;
		return this;
	}

	override abandoned(): this {
		this.fail();
		return super.abandoned();
	}
}
