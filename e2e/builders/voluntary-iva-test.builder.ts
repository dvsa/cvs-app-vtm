import type { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { SpecialistTestBuilder } from './specialist-test.builder';

export class VoluntaryIvaTestBuilder extends SpecialistTestBuilder {
	override build(): TestResultSchema {
		const record = super.build();
		delete record.testTypes[0].reapplicationDate;
		delete record.testTypes[0].centralDocs;
		return record;
	}
}
