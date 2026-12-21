import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { createInitialTestResultFormModel, toTestResult } from '../test-result-form.model';

describe('toTestResult', () => {
	it('clears a manually entered ADR certificate number when the result is fail', () => {
		const model = createInitialTestResultFormModel();
		Object.assign(model.testTypes[0], {
			testTypeId: '59',
			testResult: TestResults.FAIL,
			certificateNumber: 'ADR123',
		});

		expect(toTestResult(model).testTypes[0].certificateNumber).toBeNull();
		expect(model.testTypes[0].certificateNumber).toBe('ADR123');
	});

	it('preserves the certificate number for a passing ADR test', () => {
		const model = createInitialTestResultFormModel();
		Object.assign(model.testTypes[0], {
			testTypeId: '59',
			testResult: TestResults.PASS,
			certificateNumber: 'ADR123',
		});

		expect(toTestResult(model).testTypes[0].certificateNumber).toBe('ADR123');
	});

	it('preserves certificate numbers for failed non-ADR tests', () => {
		const model = createInitialTestResultFormModel();
		Object.assign(model.testTypes[0], {
			testTypeId: '1',
			testResult: TestResults.FAIL,
			certificateNumber: 'CERT123',
		});

		expect(toTestResult(model).testTypes[0].certificateNumber).toBe('CERT123');
	});
});
