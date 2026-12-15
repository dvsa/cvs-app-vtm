import { Injectable, inject } from '@angular/core';
import { ModTypeCode } from '@dvsa/cvs-type-definitions/types/enums/modTypeCode.enum.js';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TEST_TYPES_GROUP9_10_CENTRAL_DOCS, TEST_TYPES_GROUP15_16 } from '@models/testTypeId.enum';
import { FeatureToggleService } from '@services/feature-toggle-service/feature-toggle-service';

@Injectable({
	providedIn: 'root',
})
export class DTOLayer {
	featureToggleService = inject(FeatureToggleService);

	transformPayload(editingTestResult: TestResultSchema) {
		const testTypeId = editingTestResult.testTypes?.[0]?.testTypeId;
		if (!this.featureToggleService.shouldUseV2TestResults(testTypeId)) {
			return editingTestResult;
		}
		if (!this.featureToggleService.shouldUseV2TestResults(testTypeId)) {
			return editingTestResult.testTypes.some((testType) => TEST_TYPES_GROUP15_16.includes(testType.testTypeId))
				? this.transformModificationDetails(editingTestResult)
				: editingTestResult;
		}
		const payload = this.stripCentralDocsForNonApplicableTestTypes(editingTestResult);

		const withoutAnniversaryDate = this.stripTestAnniversaryDate(payload);
		return this.transformModificationDetails(withoutAnniversaryDate);
	}

	transformAmendPayload(editingTestResult: TestResultSchema): TestResultSchema {
		const testTypeId = editingTestResult.testTypes?.[0]?.testTypeId;
		if (!this.featureToggleService.shouldUseV2TestResults(testTypeId)) {
			return editingTestResult;
		}
		if (
			!this.featureToggleService.shouldUseV2TestResults(testTypeId) &&
			!editingTestResult.testTypes.some((testType) => TEST_TYPES_GROUP15_16.includes(testType.testTypeId))
		) {
			return editingTestResult;
		}
		return this.transformModificationDetails(editingTestResult);
	}

	private transformModificationDetails(testResult: TestResultSchema): TestResultSchema {
		return {
			...testResult,
			testTypes: testResult.testTypes.map((testType) => {
				const modType = testType.modType;
				// Copy each test type so cleanup does not change the stored form values.
				let transformed = { ...testType };
				// Omit unanswered descriptions rather than sending an invalid empty selection.
				if (modType && typeof modType !== 'string' && (modType.description == null || modType.description === '')) {
					const { description, ...withoutDescription } = modType;
					// The API accepts the legacy code-only object, although the generated type requires a description.
					transformed.modType = withoutDescription as typeof modType;
				}
				if (TEST_TYPES_GROUP15_16.includes(testType.testTypeId)) {
					// Older records may store the modification code as a string rather than an object.
					const code = typeof modType === 'string' ? modType : modType?.code;
					// Omit hidden fields so stale values cannot fail backend validation.
					if (code === ModTypeCode.P) {
						const { modificationTypeUsed, ...remaining } = transformed;
						transformed = remaining;
					} else if (code === ModTypeCode.M || code === ModTypeCode.G) {
						const { particulateTrapFitted, particulateTrapSerialNumber, ...remaining } = transformed;
						transformed = remaining;
					}
				}
				return transformed;
			}),
		};
	}

	private stripTestAnniversaryDate(editingTestResult: TestResultSchema): TestResultSchema {
		// Creation records should not have a testAnniversaryDate.
		return {
			...editingTestResult,
			testTypes: editingTestResult.testTypes.map(({ testAnniversaryDate, ...testType }) => testType),
		};
	}

	private stripCentralDocsForNonApplicableTestTypes(editingTestResult: TestResultSchema): TestResultSchema {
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
