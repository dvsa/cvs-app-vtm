import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import {
	ADR_FAILURE_PART_9,
	ADR_FAILURE_ROADWORTHINESS,
	createInitialTestResultFormModel,
	patchTestResultFormModel,
	toTestResult,
} from '../test-result-form.model';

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

describe('ADR failure form model', () => {
	it('round trips the API shape while retaining deselected notes in the draft', () => {
		const incoming = {
			testTypes: [
				{
					testTypeId: '59',
					testResult: TestResults.FAIL,
					adrFail: {
						isRwtStandardFailure: true,
						isPart9Failure: true,
						part9DocumentationNotes: 'Documents',
						part9DeclarationsNotes: 'Declarations',
						part9VehicleNotes: 'Vehicle',
					},
				},
			],
		};
		const model = patchTestResultFormModel(createInitialTestResultFormModel(), incoming);
		expect(model.testTypes[0].adrFail.reasons).toEqual([ADR_FAILURE_ROADWORTHINESS, ADR_FAILURE_PART_9]);
		expect(toTestResult(model).testTypes[0].adrFail).toEqual(incoming.testTypes[0].adrFail);
		expect(model.testTypes[0].adrFail.part9DocumentationNotes).toBe('Documents');

		model.testTypes[0].adrFail.reasons = [ADR_FAILURE_ROADWORTHINESS];
		expect(toTestResult(model).testTypes[0].adrFail).toEqual({
			isRwtStandardFailure: true,
			isPart9Failure: false,
		});
		expect(model.testTypes[0].adrFail.part9DocumentationNotes).toBe('Documents');
		model.testTypes[0].adrFail.reasons.push(ADR_FAILURE_PART_9);
		expect(toTestResult(model).testTypes[0].adrFail).toEqual(incoming.testTypes[0].adrFail);
	});

	it('preserves selected ADR failure details on an abandoned result', () => {
		const model = createInitialTestResultFormModel();
		model.testTypes[0].testTypeId = '59';
		model.testTypes[0].testResult = TestResults.ABANDONED;
		model.testTypes[0].adrFail.reasons = [ADR_FAILURE_PART_9];
		model.testTypes[0].adrFail.part9DocumentationNotes = 'Documents';
		expect(toTestResult(model).testTypes[0].adrFail).toEqual({
			isRwtStandardFailure: false,
			isPart9Failure: true,
			part9DocumentationNotes: 'Documents',
		});
		model.testTypes[0].adrFail.reasons = [];
		expect(toTestResult(model).testTypes[0].adrFail).toBeUndefined();
	});

	it('omits empty notes and does not add ADR data to other tests or results', () => {
		const model = createInitialTestResultFormModel();
		model.testTypes[0].testTypeId = '59';
		model.testTypes[0].testResult = TestResults.FAIL;
		model.testTypes[0].adrFail.reasons = [ADR_FAILURE_PART_9];
		model.testTypes[0].adrFail.part9DocumentationNotes = '';
		model.testTypes[0].adrFail.part9VehicleNotes = 'Vehicle';
		expect(toTestResult(model).testTypes[0].adrFail).toEqual({
			isRwtStandardFailure: false,
			isPart9Failure: true,
			part9VehicleNotes: 'Vehicle',
		});
		model.testTypes[0].testResult = TestResults.PASS;
		expect(toTestResult(model).testTypes[0].adrFail).toBeUndefined();
		model.testTypes[0].testTypeId = '1';
		model.testTypes[0].testResult = TestResults.FAIL;
		expect(toTestResult(model).testTypes[0].adrFail).toBeUndefined();
	});

	it('preserves custom defect reference normalization alongside ADR failure data', () => {
		const model = patchTestResultFormModel(createInitialTestResultFormModel(), {
			testTypes: [
				{
					testTypeId: '59',
					testResult: TestResults.FAIL,
					customDefects: [{ defectName: 'Missing reference' }, { defectName: 'With reference', referenceNumber: 'A1' }],
					adrFail: { isRwtStandardFailure: true, isPart9Failure: false },
				},
			],
		});
		expect(model.testTypes[0].customDefects.map((defect) => defect.referenceNumber)).toEqual([null, 'A1']);
		const result = toTestResult(model).testTypes[0];
		expect(result.customDefects?.map((defect) => defect.referenceNumber)).toEqual([undefined, 'A1']);
		expect(result.adrFail).toEqual({ isRwtStandardFailure: true, isPart9Failure: false });
	});
});
