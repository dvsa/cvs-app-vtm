import { randomInt } from 'node:crypto';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb-vehicle-type';
import dayjs from 'dayjs';
import type { CreatedTechnicalRecord } from '../api/technical-records.api';
import type { TestVisit } from '../api/test-results.api';
import { ContingencyTestBuilder } from './contingency-test.builder';

export class CoifTestBuilder extends ContingencyTestBuilder {
	constructor(
		vehicle: TechRecordType<'psv', 'put'>,
		reference: CreatedTechnicalRecord,
		visit: TestVisit,
		testType: { id: string; name: string }
	) {
		super(vehicle, reference, visit, testType);
		this.withReason('Specialist group 2 COIF contingency regression').withNotes('COIF with annual test regression');
		this.pass().withSeatbeltCheck();
	}

	pass(): this {
		const type = this.record.testTypes[0];
		type.testResult = TestResults.PASS;
		type.customDefects = [];
		type.secondaryCertificateNumber = `COIF${randomInt(10_000_000, 100_000_000)}${randomInt(10_000_000, 100_000_000)}`;
		return this;
	}

	override fail(): this {
		super.fail();
		const type = this.record.testTypes[0];
		type.secondaryCertificateNumber = null;
		delete type.testExpiryDate;
		delete type.testAnniversaryDate;
		type.customDefects = [
			{
				referenceNumber: 'COIF1',
				defectName: 'Seatbelt anchorage insecure',
				defectNotes: 'Excessive movement at the seatbelt anchorage',
			},
		];
		return this;
	}

	prs(): this {
		this.fail();
		this.record.testTypes[0].testResult = TestResults.PRS;
		return this;
	}

	withSeatbeltCheck(carriedOut: boolean | null = true): this {
		const type = this.record.testTypes[0];
		type.seatbeltInstallationCheckDate = carriedOut;
		type.numberOfSeatbeltsFitted = carriedOut ? 30 : null;
		type.lastSeatbeltInstallationCheckDate = carriedOut ? this.record.testStartTimestamp.slice(0, 10) : null;
		return this;
	}

	withValidityDates(): this {
		const type = this.record.testTypes[0];
		type.testExpiryDate = dayjs(this.record.testStartTimestamp).add(1, 'year').startOf('day').toISOString();
		type.testAnniversaryDate = type.testExpiryDate;
		return this;
	}

	override abandoned(): this {
		super.abandoned();
		const type = this.record.testTypes[0];
		type.reasonForAbandoning =
			'Items on the vehicle/trailer have not been removed or secured as required by the examiner.';
		type.additionalCommentsForAbandon = 'Presenter unable to remove items obstructing the COIF inspection';
		return this;
	}
}
