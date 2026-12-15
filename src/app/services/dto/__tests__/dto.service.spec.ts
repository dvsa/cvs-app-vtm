import { TestBed } from '@angular/core/testing';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { createMockTestResult } from '@mocks/test-result.mock';
import { createMockTestType } from '@mocks/test-type.mock';
import { FeatureFlags, FeatureToggleService } from '@services/feature-toggle-service/feature-toggle-service';
import { DTOLayer } from '../dto.service';

describe('DTOLayer', () => {
	let service: DTOLayer;
	const featureToggleService = { isFeatureEnabled: vi.fn<(feature: string) => boolean>() };
	const createResult = () =>
		createMockTestResult({
			testTypes: ['41', '1'].map((testTypeId) =>
				createMockTestType({
					testTypeId,
					testResult: TestResults.PASS,
					testAnniversaryDate: '2027-11-09',
					certificateNumber: `certificate-${testTypeId}`,
					centralDocs: { issueRequired: true, notes: 'Issue certificate', reasonsForIssue: ['Replacement'] },
				})
			),
		});

	beforeEach(() => {
		featureToggleService.isFeatureEnabled.mockReturnValue(true);
		TestBed.configureTestingModule({
			providers: [{ provide: FeatureToggleService, useValue: featureToggleService }],
		});
		service = TestBed.inject(DTOLayer);
	});

	it('leaves the payload untouched when the refactor is disabled', () => {
		featureToggleService.isFeatureEnabled.mockReturnValue(false);
		const result = createResult();
		const original = structuredClone(result);

		expect(service.transformCreatePayload(result)).toBe(result);
		expect(result).toEqual(original);
		expect(featureToggleService.isFeatureEnabled).toHaveBeenCalledWith(FeatureFlags.TEST_RESULT_REFACTOR);
	});

	it('removes anniversary dates and retains central documents only for applicable tests without mutating input', () => {
		featureToggleService.isFeatureEnabled.mockImplementation(
			(feature) => feature === FeatureFlags.TEST_RESULT_REFACTOR
		);
		const result = createResult();
		const original = structuredClone(result);
		Object.freeze(result);
		Object.freeze(result.testTypes);
		result.testTypes.forEach(Object.freeze);

		const payload = service.transformCreatePayload(result);

		const { testAnniversaryDate: firstAnniversary, ...firstTest } = original.testTypes[0];
		const { testAnniversaryDate: secondAnniversary, centralDocs, ...secondTest } = original.testTypes[1];
		expect(payload).toEqual({ ...original, testTypes: [firstTest, secondTest] });
		expect(result).toEqual(original);
	});

	it('accepts test types without optional fields and an empty test list', () => {
		const testType = createMockTestType({ testTypeId: '1' });
		delete testType.testAnniversaryDate;
		delete testType.centralDocs;
		const result = createMockTestResult({ testTypes: [testType] });

		expect(service.transformCreatePayload(result)).toEqual(result);
		expect(service.transformCreatePayload(createMockTestResult())).toEqual(createMockTestResult());
	});

	it.each([
		[false, false, '39', false],
		[false, true, '39', false],
		[true, false, '39', true],
		[true, true, '39', true],
		[false, false, '1', false],
		[false, true, '1', false],
		[true, false, '1', false],
		[true, true, '1', true],
	])(
		'gates amendment cleanup for create=%s, amend=%s and test type %s',
		(createEnabled, amendEnabled, testTypeId, shouldTransform) => {
			featureToggleService.isFeatureEnabled.mockImplementation((feature) =>
				feature === 'testresultcreate' ? createEnabled : amendEnabled
			);
			const result = createMockTestResult({
				testTypes: [createMockTestType({ testTypeId, modType: { code: 'p', description: '' } })],
			});
			const original = structuredClone(result);

			const payload = service.transformAmendPayload(result);

			expect(payload.testTypes[0].modType).toEqual(shouldTransform ? { code: 'p' } : { code: 'p', description: '' });
			if (!shouldTransform) expect(payload).toBe(result);
			expect(result).toEqual(original);
		}
	);

	describe('modification descriptions', () => {
		it.each(['p', 'm', 'g'])('omits an empty description for code %s without mutating the input', (code) => {
			const modType = { code, description: '' };
			const result = createMockTestResult({ testTypes: [createMockTestType({ testTypeId: '39', modType })] });
			Object.freeze(modType);
			const original = structuredClone(result);

			const payload = service.transformCreatePayload(result);

			expect(JSON.parse(JSON.stringify(payload)).testTypes[0].modType).toEqual({ code });
			expect(result).toEqual(original);
		});

		it('omits a null description', () => {
			const testType = createMockTestType({ modType: { code: 'p', description: '' } });
			Object.assign(testType.modType!, { description: null });
			const result = createMockTestResult({ testTypes: [testType] });

			expect(service.transformCreatePayload(result).testTypes[0].modType).toEqual({ code: 'p' });
		});

		it('preserves selected descriptions, legacy strings, and missing modification types', () => {
			const testTypes = [
				createMockTestType({ modType: { code: 'p', description: 'particulate trap' } }),
				createMockTestType({ modType: 'm' }),
				createMockTestType({ modType: null }),
				createMockTestType({ modType: undefined }),
			];
			const result = createMockTestResult({ testTypes });

			expect(service.transformCreatePayload(result).testTypes.map((testType) => testType.modType)).toEqual(
				testTypes.map((testType) => testType.modType)
			);
		});

		it('cleans an amendment without removing creation-only fields', () => {
			const result = createResult();
			result.testTypes[0].modType = { code: 'p', description: '' };
			const original = structuredClone(result);

			const payload = service.transformAmendPayload(result);

			expect(payload.testTypes[0].modType).toEqual({ code: 'p' });
			expect(payload.testTypes[0].testAnniversaryDate).toBe('2027-11-09');
			expect(payload.testTypes[0].centralDocs).toEqual(original.testTypes[0].centralDocs);
			expect(payload.testTypes[1]).toEqual(original.testTypes[1]);
			expect(result).toEqual(original);
		});

		describe('inactive modification details', () => {
			it('cleans group 15/16 creation when only the creation feature is enabled', () => {
				featureToggleService.isFeatureEnabled.mockImplementation((feature) => feature === 'testresultcreate');
				const result = createMockTestResult({
					testTypes: [
						createMockTestType({
							testTypeId: '39',
							modType: { code: 'p', description: '' },
							modificationTypeUsed: 'x'.repeat(101),
						}),
					],
				});

				const payload = service.transformCreatePayload(result);
				expect(payload.testTypes[0]).not.toHaveProperty('modificationTypeUsed');
				expect(payload.testTypes[0].modType).toEqual({ code: 'p' });
				expect(payload.testTypes[0].testAnniversaryDate).toBe(result.testTypes[0].testAnniversaryDate);
			});

			it.each([
				[
					'p',
					{
						modificationTypeUsed: 'x'.repeat(101),
						particulateTrapFitted: 'filter',
						particulateTrapSerialNumber: '123',
					},
				],
				[
					'm',
					{
						modificationTypeUsed: 'engine',
						particulateTrapFitted: 'x'.repeat(101),
						particulateTrapSerialNumber: 'y'.repeat(101),
					},
				],
				[
					'g',
					{
						modificationTypeUsed: 'engine',
						particulateTrapFitted: 'x'.repeat(101),
						particulateTrapSerialNumber: 'y'.repeat(101),
					},
				],
			])('omits inactive fields for code %s in creation and amendment', (code, details) => {
				for (const modType of [{ code, description: '' }, code]) {
					const result = createMockTestResult({
						testTypes: [createMockTestType({ testTypeId: '39', modType, ...details })],
					});
					const original = structuredClone(result);
					Object.freeze(result.testTypes[0]);
					for (const payload of [service.transformCreatePayload(result), service.transformAmendPayload(result)]) {
						const testType = payload.testTypes[0];
						if (code === 'p') {
							expect(testType).not.toHaveProperty('modificationTypeUsed');
							expect(testType.particulateTrapFitted).toBe('filter');
							expect(testType.particulateTrapSerialNumber).toBe('123');
						} else {
							expect(testType.modificationTypeUsed).toBe('engine');
							expect(testType).not.toHaveProperty('particulateTrapFitted');
							expect(testType).not.toHaveProperty('particulateTrapSerialNumber');
						}
					}
					expect(result).toEqual(original);
				}
			});

			it.each([null, undefined, 'unknown', { code: '', description: '' }])(
				'preserves details when the modification code is missing or unrecognized',
				(modType) => {
					const testType = createMockTestType({ testTypeId: '39', modType });
					const result = createMockTestResult({ testTypes: [testType] });
					const transformed = service.transformAmendPayload(result).testTypes[0];
					expect(transformed.modificationTypeUsed).toBe(testType.modificationTypeUsed);
					expect(transformed.particulateTrapFitted).toBe(testType.particulateTrapFitted);
					expect(transformed.particulateTrapSerialNumber).toBe(testType.particulateTrapSerialNumber);
				}
			);

			it('leaves details of other test groups unchanged', () => {
				const result = createMockTestResult({ testTypes: [createMockTestType({ testTypeId: '1' })] });
				expect(service.transformAmendPayload(result)).toEqual(result);
			});
		});
	});
});
