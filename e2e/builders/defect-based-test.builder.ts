import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import type { DefectDetailsSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { ContingencyTestBuilder } from './contingency-test.builder';
import { registrationPlateDefect, trailerCouplingDefect } from './helpers/test-defects';

export class DefectBasedTestBuilder extends ContingencyTestBuilder {
	pass(): this {
		this.record.testTypes[0].testResult = TestResults.PASS;
		this.record.testTypes[0].defects = [];
		return this;
	}

	override fail(defect?: DefectDetailsSchema): this {
		super.fail();
		this.record.testTypes[0].defects = [
			structuredClone(
				defect ?? (this.record.vehicleType === 'trl' ? trailerCouplingDefect() : registrationPlateDefect())
			),
		];
		return this;
	}

	prs(): this {
		this.record.testTypes[0].testResult = TestResults.PRS;
		this.record.testTypes[0].defects = [
			this.record.vehicleType === 'trl' ? trailerCouplingDefect(true) : registrationPlateDefect({ prs: true }),
		];
		return this;
	}
}
