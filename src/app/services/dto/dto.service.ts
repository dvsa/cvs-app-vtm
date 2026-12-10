import { Injectable, inject } from '@angular/core';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TestResultPayload } from '@models/test-results/test-result-payload.model';
import { TEST_TYPES_GROUP4_SPEC_TEST, TEST_TYPES_GROUP9_10_CENTRAL_DOCS } from '@models/testTypeId.enum';
import { FeatureToggleService } from '@services/feature-toggle-service/feature-toggle-service';

@Injectable({
	providedIn: 'root',
})
export class DTOLayer {
	featureToggleService = inject(FeatureToggleService);

	transformPayload(editingTestResult: TestResultSchema) {
		const result = this.stripInapplicableSecondaryCertificate(editingTestResult);
		if (
			!this.featureToggleService.isFeatureEnabled('testresultcreate') ||
			!this.featureToggleService.isFeatureEnabled('testresultamend')
		) {
			return result;
		}
		const payload = this.stripCentralDocsForNonApplicableTestTypes(result);

		return this.stripTestAnniversaryDate(payload);
	}

	stripInapplicableSecondaryCertificate(testResult: TestResultSchema): TestResultPayload {
		if (testResult.testStatus === TestStatus.CANCELLED) return testResult;
		const needsStripping = (testType: TestResultSchema['testTypes'][number]) =>
			TEST_TYPES_GROUP4_SPEC_TEST.includes(testType.testTypeId) &&
			this.featureToggleService.shouldUseV2TestResults(testType.testTypeId) &&
			(testType.testResult === TestResults.FAIL || testType.testResult === TestResults.PRS) &&
			'secondaryCertificateNumber' in testType;
		if (!testResult.testTypes.some(needsStripping)) return testResult;

		return {
			...testResult,
			testTypes: testResult.testTypes.map((testType) => {
				if (needsStripping(testType)) {
					const { secondaryCertificateNumber, ...withoutSecondaryCertificate } = testType;
					return withoutSecondaryCertificate;
				}
				return testType;
			}),
		};
	}

	private stripTestAnniversaryDate(editingTestResult: TestResultPayload): TestResultPayload {
		// transformPayload is called for Creations only. When creating a record, there should be no testAnniversaryDate
		return {
			...editingTestResult,
			testTypes: editingTestResult.testTypes.map(({ testAnniversaryDate, ...testType }) => testType),
		};
	}

	private stripCentralDocsForNonApplicableTestTypes(editingTestResult: TestResultPayload): TestResultPayload {
		return {
			...editingTestResult,
			testTypes: editingTestResult.testTypes.map((testType) => {
				if (!TEST_TYPES_GROUP9_10_CENTRAL_DOCS.includes(testType.testTypeId)) {
					const { centralDocs, ...testTypeWithoutCentralDocs } = testType;
					return testTypeWithoutCentralDocs;
				}
				return testType;
			}),
		};
	}
}
