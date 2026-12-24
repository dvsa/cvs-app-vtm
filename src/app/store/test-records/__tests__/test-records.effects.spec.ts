import { HttpErrorResponse } from '@angular/common/http';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { GlobalError } from '@core/components/global-error/global-error.interface';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { RecallsSchema } from '@dvsa/cvs-type-definitions/types/v1/recalls';
import { TestResultSchema, VehicleType } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategoryPsv.enum.js';
import { contingencyTestTemplates } from '@forms/templates/test-records/create-master.template';
import { MASTER_TEST_TEMPLATE } from '@forms/templates/test-records/master.template';
import { mockTestResult, mockTestResultList } from '@mocks/mock-test-result';
import { createMockTestResult } from '@mocks/test-result.mock';
import { createMockTestType } from '@mocks/test-type.mock';
import { TypeOfTest } from '@models/test-results/typeOfTest.enum';
import { OdometerReadingUnits } from '@models/test-types/odometer-unit.enum';
import { resultOfTestEnum } from '@models/test-types/test-type.model';
import { StatusCodes, VehicleTypes } from '@models/vehicle-tech-record.model';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { DTOLayer } from '@services/dto/dto.service';
import { DynamicFormService } from '@services/dynamic-forms/dynamic-form.service';
import { FormNode, FormNodeTypes } from '@services/dynamic-forms/dynamic-form.types';
import { FeatureToggleService } from '@services/feature-toggle-service/feature-toggle-service';
import { HttpService } from '@services/http/http.service';
import { RouterService } from '@services/router/router.service';
import { TestRecordsService } from '@services/test-records/test-records.service';
import { TestService } from '@services/test/test.service';
import { UserService } from '@services/user-service/user-service';
import { State, initialAppState } from '@store/index';
import { selectQueryParams, selectRouteNestedParams } from '@store/router/router.selectors';
import { techRecord } from '@store/technical-records';
import {
	contingencyTestTypeSelected,
	createTestResult,
	createTestResultFailed,
	createTestResultSuccess,
	editingTestResult,
	editingTestResultV2,
	fetchSelectedTestResult,
	fetchSelectedTestResultFailed,
	fetchSelectedTestResultSuccess,
	fetchTestResultsBySystemNumber,
	fetchTestResultsBySystemNumberFailed,
	fetchTestResultsBySystemNumberSuccess,
	getRecalls,
	getRecallsFailure,
	getRecallsSuccess,
	isTestTypeOldIvaOrMsva,
	patchEditingTestResult,
	selectedTestResultState,
	setTestResultLoading,
	templateSectionsChanged,
	testResultInEdit,
	testTypeIdChanged,
	updateResultOfTest,
	updateTestResult,
	updateTestResultFailed,
	updateTestResultSuccess,
} from '@store/test-records';
import { Observable, firstValueFrom, of } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';
import { vi } from 'vitest';
import { TestResultsEffects } from '../test-records.effects';

const masterTpl = {
	psv: {
		default: {
			test: <FormNode>{
				name: 'Default',
				type: FormNodeTypes.GROUP,
				children: [
					{
						name: 'testTypes',
						type: FormNodeTypes.ARRAY,
						children: [
							{
								name: '0',
								type: FormNodeTypes.GROUP,
								children: [{ name: 'testTypeId', type: FormNodeTypes.CONTROL, value: '' }],
							},
						],
					},
				],
			},
		},
		testTypesGroup1: {
			test: <FormNode>{
				name: 'Test',
				type: FormNodeTypes.GROUP,
				children: [
					{
						name: 'testTypes',
						type: FormNodeTypes.ARRAY,
						children: [
							{
								name: '0',
								type: FormNodeTypes.GROUP,
								children: [{ name: 'testTypeId', type: FormNodeTypes.CONTROL, value: '' }],
							},
						],
					},
				],
			},
		},
		testTypesSpecialistGroup1: {
			test: <FormNode>{
				name: 'NewSpecialistTest',
				type: FormNodeTypes.GROUP,
				children: [
					{
						name: 'testTypes',
						type: FormNodeTypes.ARRAY,
						children: [
							{
								name: '0',
								type: FormNodeTypes.GROUP,
								children: [{ name: 'testTypeId', type: FormNodeTypes.CONTROL, value: '' }],
							},
						],
					},
				],
			},
		},
		testTypesSpecialistGroup1OldIVAorMSVA: {
			test: <FormNode>{
				name: 'OldSpecialistTest',
				type: FormNodeTypes.GROUP,
				children: [
					{
						name: 'testTypes',
						type: FormNodeTypes.ARRAY,
						children: [
							{
								name: '0',
								type: FormNodeTypes.GROUP,
								children: [{ name: 'testTypeId', type: FormNodeTypes.CONTROL, value: '' }],
							},
						],
					},
				],
			},
		},
	},
};

const removeUndefinedObjectProperties = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(removeUndefinedObjectProperties);

	if (value && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
		return Object.fromEntries(
			Object.entries(value)
				.filter(([, entry]) => entry !== undefined)
				.map(([key, entry]) => [key, removeUndefinedObjectProperties(entry)])
		);
	}

	return value;
};

describe('TestResultsEffects', () => {
	let effects: TestResultsEffects;
	let actions$ = new Observable<Action>();
	let testScheduler: TestScheduler;
	let testResultsService: TestRecordsService;
	let store: MockStore<State>;
	let featureToggleService: FeatureToggleService;
	let httpService: HttpService;
	let router: Router;

	beforeEach(() => {
		TestBed.configureTestingModule({
			imports: [HttpClientTestingModule, RouterTestingModule],
			providers: [
				TestResultsEffects,
				{ provide: MASTER_TEST_TEMPLATE, useValue: masterTpl },
				provideMockActions(() => actions$),
				TestRecordsService,
				provideMockStore({
					initialState: initialAppState,
					selectors: [
						{
							selector: selectRouteNestedParams,
							value: [
								{
									systemNumber: 'systemNumber01',
									testResultId: 'testResult01',
								},
							],
						},
					],
				}),
				{
					provide: UserService,
					useValue: {
						user$: of({ name: 'testername', userEmail: 'test@test.com', oid: '123zxc' }),
						name$: of('name'),
						userEmail$: of('userEmail'),
						id$: of('iod'),
					},
				},
				RouterService,
				DynamicFormService,
				FeatureToggleService,
				{
					provide: DTOLayer,
					useValue: {
						transformCreatePayload: vi.fn((value: TestResultSchema) => value),
						transformAmendPayload: vi.fn((value: TestResultSchema) => value),
					},
				},
				{
					provide: HttpService,
					useValue: {
						getRecalls: vi.fn(),
						getTestTypesid: vi.fn().mockReturnValue(of(createMockTestType())),
						waitForTechRecord: vi.fn(),
					},
				},
			],
		});

		store = TestBed.inject(MockStore);
		effects = TestBed.inject(TestResultsEffects);
		testResultsService = TestBed.inject(TestRecordsService);
		featureToggleService = TestBed.inject(FeatureToggleService);
		httpService = TestBed.inject(HttpService);
		router = TestBed.inject(Router);
	});

	beforeEach(() => {
		testScheduler = new TestScheduler((actual, expected) => {
			expect(removeUndefinedObjectProperties(actual)).toEqual(removeUndefinedObjectProperties(expected));
		});
	});

	describe('fetchTestResultsBySystemNumber$', () => {
		it('should return fetchTestResultBySystemNumberSuccess action on successfull API call', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResults = mockTestResultList();

				// mock action to trigger effect
				actions$ = hot('-a--', { a: fetchTestResultsBySystemNumber });

				// mock service call
				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(cold('--a|', { a: testResults }));

				// expect effect to return success action
				expectObservable(effects.fetchTestResultsBySystemNumber$).toBe('---b', {
					b: fetchTestResultsBySystemNumberSuccess({ payload: testResults }),
				});
			});
		});

		it('should return fetchTestResultsBySystemNumberFailed action on API error', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a--', { a: fetchTestResultsBySystemNumber });

				const expectedError = new HttpErrorResponse({
					status: 500,
					statusText: 'Internal server error',
				});
				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(cold('--#|', {}, expectedError));

				expectObservable(effects.fetchTestResultsBySystemNumber$).toBe('---b', {
					b: fetchTestResultsBySystemNumberFailed({
						error: 'Http failure response for (unknown url): 500 Internal server error',
					}),
				});
			});
		});

		it('should return fetchTestResultsBySystemNumberSuccess on a 404', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a--', { a: fetchTestResultsBySystemNumber });

				const expectedError = new HttpErrorResponse({
					status: 404,
					statusText: 'Not found',
				});
				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(cold('--#|', {}, expectedError));

				expectObservable(effects.fetchTestResultsBySystemNumber$).toBe('---b', {
					b: fetchTestResultsBySystemNumberSuccess({ payload: [] as TestResultSchema[] }),
				});
			});
		});
	});

	describe('fetchSelectedTestResult$', () => {
		it('should return fetchSelectedTestResultSuccess', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResult = mockTestResult();

				actions$ = hot('-a-', { a: fetchSelectedTestResult() });

				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(
					cold('--a|', { a: [testResult] })
				);

				expectObservable(effects.fetchSelectedTestResult$).toBe('---b', {
					b: fetchSelectedTestResultSuccess({ payload: testResult }),
				});
			});
		});

		it('should return fetchSelectedTestResultFailed if API returns empty array', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: fetchSelectedTestResult() });

				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(cold('--a|', { a: [] }));

				expectObservable(effects.fetchSelectedTestResult$).toBe('---b', {
					b: fetchSelectedTestResultFailed({ error: 'Test result not found' }),
				});
			});
		});

		it('should return fetchSelectedTestResultFailed if API returns an error', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: fetchSelectedTestResult() });

				// mock service call
				const expectedError = new HttpErrorResponse({
					status: 400,
					statusText: 'Bad Request',
				});
				vi.spyOn(testResultsService, 'fetchTestResultbySystemNumber').mockReturnValue(cold('--#|', {}, expectedError));

				expectObservable(effects.fetchSelectedTestResult$).toBe('---b', {
					b: fetchSelectedTestResultFailed({ error: 'Http failure response for (unknown url): 400 Bad Request' }),
				});
			});
		});
	});

	describe('updateTestResult$', () => {
		const newTestResult = { testResultId: '1', testTypes: [{ testTypeId: '1' }] } as TestResultSchema;

		it.each([TestResults.FAIL, TestResults.PRS])(
			'preserves a group 4 secondary certificate on amendment to %s',
			async (outcome) => {
				const testResult = createMockTestResult({
					testTypes: [
						createMockTestType({ testTypeId: '147', testResult: outcome, secondaryCertificateNumber: 'stale' }),
					],
				});
				const save = vi.spyOn(testResultsService, 'saveTestResult').mockReturnValue(of(testResult));
				actions$ = of(updateTestResult({ value: testResult }));

				await firstValueFrom(effects.updateTestResult$);

				expect(save).toHaveBeenCalledOnce();
				expect(save.mock.calls[0][2].testTypes[0].secondaryCertificateNumber).toBe('stale');
				expect(testResult.testTypes[0].secondaryCertificateNumber).toBe('stale');
			}
		);
		it.each([
			[false, false, false],
			[false, true, false],
			[true, false, true],
			[true, true, true],
		])('applies amendment cleanup with create=%s and amend=%s', (_createEnabled, _amendEnabled, shouldTransform) => {
			vi.spyOn(featureToggleService, 'shouldUseV2TestResults').mockReturnValue(shouldTransform);
			const dtoLayer = TestBed.inject(DTOLayer);
			vi.mocked(dtoLayer.transformAmendPayload).mockImplementation((testResult) =>
				shouldTransform
					? {
							...testResult,
							testTypes: testResult.testTypes.map((testType) => {
								const { modificationTypeUsed, modType, ...rest } = testType;
								return {
									...rest,
									modType: modType && typeof modType !== 'string' ? { code: modType.code } : modType,
								};
							}),
						}
					: testResult
			);
			const value = createMockTestResult({
				testTypes: [
					createMockTestType({
						testTypeId: '39',
						testAnniversaryDate: '2027-11-09',
						modType: { code: 'p', description: '' },
						modificationTypeUsed: 'x'.repeat(101),
						particulateTrapFitted: 'filter',
					}),
				],
			});
			const original = structuredClone(value);
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: updateTestResult({ value }) });
				const save = vi.spyOn(testResultsService, 'saveTestResult').mockReturnValue(cold('---b', { b: value }));

				expectObservable(effects.updateTestResult$).toBe('----b', {
					b: updateTestResultSuccess({ payload: { id: value.testResultId, changes: value } }),
				});
				testScheduler.flush();

				expect(save).toHaveBeenCalledOnce();
				const submitted = save.mock.calls[0][2];
				expect(submitted.testTypes[0].modType).toEqual(
					shouldTransform ? { code: 'p' } : { code: 'p', description: '' }
				);
				if (shouldTransform) {
					expect(submitted.testTypes[0]).not.toHaveProperty('modificationTypeUsed');
				} else {
					expect(submitted.testTypes[0].modificationTypeUsed).toBe('x'.repeat(101));
				}
				expect(submitted.testTypes[0].particulateTrapFitted).toBe('filter');
				expect(submitted.testTypes[0].testAnniversaryDate).toBe('2027-11-09');
				expect(value).toEqual(original);
			});
		});

		it('should dispatch updateTestResultSuccess with return payload', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: updateTestResult({ value: newTestResult }) });

				vi.spyOn(testResultsService, 'saveTestResult').mockReturnValue(cold('---b', { b: newTestResult }));
				const dtoLayer = TestBed.inject(DTOLayer);

				expectObservable(effects.updateTestResult$).toBe('----b', {
					b: updateTestResultSuccess({ payload: { id: '1', changes: newTestResult } }),
				});
				testScheduler.flush();
				expect(dtoLayer.transformAmendPayload).toHaveBeenCalled();
			});
		});

		it('should dispatch updateTestResultFailed action with empty errors array', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: updateTestResult({ value: newTestResult }) });

				vi.spyOn(testResultsService, 'saveTestResult').mockReturnValue(
					cold('---#|', {}, new HttpErrorResponse({ status: 500, error: 'some error' }))
				);

				expectObservable(effects.updateTestResult$).toBe('----b', {
					b: updateTestResultFailed({ errors: [] }),
				});
			});
		});

		it('should dispatch updateTestResultFailed action with validation errors', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a-', { a: updateTestResult({ value: newTestResult }) });

				vi.spyOn(testResultsService, 'saveTestResult').mockReturnValue(
					cold(
						'---#|',
						{},
						new HttpErrorResponse({
							status: 400,
							error: { errors: ['"name" is missing', '"age" is missing', 'random error'] },
						})
					)
				);

				const expectedErrors: GlobalError[] = [
					{ error: '"name" is missing', anchorLink: 'name' },
					{ error: '"age" is missing', anchorLink: 'age' },
					{ error: 'random error', anchorLink: '' },
				];
				expectObservable(effects.updateTestResult$).toBe('----b', {
					b: updateTestResultFailed({ errors: expectedErrors }),
				});
			});
		});
	});

	describe('generateSectionTemplatesAndtestResultToUpdate$', () => {
		beforeEach(() => {
			store.resetSelectors();
			vi.resetModules();
		});
		it('should automatically set the euVehicleCategory to M1 if vehicleType is Car', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.CAR,
				testTypes: [createMockTestType({ testTypeId: '1' })],
			});
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(testResultInEdit, testResult);

				actions$ = hot('-a', {
					a: contingencyTestTypeSelected({
						testType: '1',
					}),
				});

				expectObservable(effects.generateContingencyTestTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(contingencyTestTemplates.car.default as Record<string, FormNode>),
						sectionsValue: {
							bodyType: undefined,
							countryOfRegistration: '',
							createdAt: '',
							createdById: undefined,
							createdByName: undefined,
							euVehicleCategory: 'm1',
							firstUseDate: null,
							lastUpdatedAt: undefined,
							lastUpdatedById: undefined,
							lastUpdatedByName: undefined,
							make: undefined,
							model: undefined,
							noOfAxles: undefined,
							numberOfWheelsDriven: undefined,
							odometerReading: 0,
							odometerReadingUnits: 'kilometres',
							preparerId: '',
							preparerName: '',
							reasonForCancellation: undefined,
							reasonForCreation: undefined,
							recalls: undefined,
							regnDate: undefined,
							shouldEmailCertificate: undefined,
							source: undefined,
							systemNumber: '',
							testResultId: '',
							testStartTimestamp: '',
							testStationName: '',
							testStationPNumber: '',
							testStationType: 'atf',
							testStatus: undefined,
							testTypes: [
								{
									additionalCommentsForAbandon: null,
									additionalNotesRecorded: '',
									certificateLink: undefined,
									certificateNumber: '',
									defects: [],
									deletionFlag: undefined,
									name: '',
									prohibitionIssued: false,
									reasonForAbandoning: '',
									secondaryCertificateNumber: null,
									testAnniversaryDate: 'testAnniversaryDate',
									testCode: 'testCode',
									testExpiryDate: '',
									testNumber: 'testNumber',
									testResult: 'fail',
									testTypeEndTimestamp: '',
									testTypeId: '1',
									testTypeName: '',
									testTypeStartTimestamp: '',
								},
							],
							testerEmailAddress: '',
							testerName: '',
							testerStaffId: '',
							typeOfTest: 'contingency',
							vehicleClass: null,
							vehicleConfiguration: null,
							vehicleSize: undefined,
							vehicleSubclass: [],
							vehicleType: 'car',
							vin: '',
							vrm: '',
							vtg15: {
								vtg15Required: null,
								unNumber: null,
								primaryHazardClassification: null,
								secondaryHazardClassification: null,
								media: [{ path: ' ', reason: 'Contingency test', type: 'failReason' }],
							},
						} as unknown as TestResultSchema,
					}),
				});
			});
		});

		it('should dispatch templateSectionsChanged with new sections and test result', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '1' })],
			});
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectedTestResultState, testResult);

				actions$ = hot('-a', {
					a: editingTestResult({
						testTypeId: '1',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-(bc)', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(masterTpl.psv['testTypesGroup1'] as Record<string, FormNode>),
						sectionsValue: { testTypes: [{ testTypeId: '1' }] } as unknown as TestResultSchema,
					}),
					c: updateResultOfTest(),
				});
			});
		});
		it.each([true, false])('only retains ADR failure details when V2 requests it: %s', (preserveAdrFail) => {
			const adrFail = { isRwtStandardFailure: true, isPart9Failure: false };
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '59', adrFail })],
			});
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectedTestResultState, testResult);
				actions$ = hot('-a', {
					a: preserveAdrFail ? editingTestResultV2({ testTypeId: '59' }) : editingTestResult({ testTypeId: '59' }),
				});
				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-(bc)', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(masterTpl.psv.default),
						sectionsValue: {
							testTypes: [{ testTypeId: '59', ...(preserveAdrFail ? { adrFail } : {}) }],
						} as unknown as TestResultSchema,
					}),
					c: updateResultOfTest(),
				});
			});
		});
		it('should dispatch templateSectionsChanged with new sections when custom defects is not present', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '126' })],
			});
			vi.spyOn(featureToggleService, 'isFeatureEnabled').mockReturnValue(true);
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectQueryParams, { edit: 'true' });
				store.overrideSelector(selectedTestResultState, testResult);
				store.overrideSelector(isTestTypeOldIvaOrMsva, false);

				actions$ = hot('-a', {
					a: editingTestResult({
						testTypeId: '126',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-(bc)', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(masterTpl.psv['testTypesSpecialistGroup1'] as Record<string, FormNode>),
						sectionsValue: { testTypes: [{ testTypeId: '126' }] } as unknown as TestResultSchema,
					}),
					c: updateResultOfTest(),
				});
			});
		});
		it('should dispatch templateSectionsChanged with old sections when custom defects is present', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '126' })],
			});
			vi.spyOn(featureToggleService, 'isFeatureEnabled').mockReturnValue(true);
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectQueryParams, { edit: 'true' });
				store.overrideSelector(selectedTestResultState, testResult);
				store.overrideSelector(isTestTypeOldIvaOrMsva, true);

				actions$ = hot('-a', {
					a: editingTestResult({
						testTypeId: '126',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-(bc)', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(
							masterTpl.psv['testTypesSpecialistGroup1OldIVAorMSVA'] as Record<string, FormNode>
						),
						sectionsValue: { testTypes: [{ testTypeId: '126' }] } as unknown as TestResultSchema,
					}),
					c: updateResultOfTest(),
				});
			});
		});
		it('should return empty section templates if action testResult.vehicleType === undefined', () => {
			const testResult = createMockTestResult({
				vehicleType: undefined,
				testTypes: [createMockTestType({ testTypeId: '1' })],
			});

			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectedTestResultState, testResult);
				actions$ = hot('-a', {
					a: testTypeIdChanged({
						testTypeId: '1',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: [],
						sectionsValue: undefined,
					}),
				});
			});
		});

		it('should return empty section templates if action testResult.vehicleType is not known by masterTpl', () => {
			const testResult = createMockTestResult({
				vehicleType: 'car' as VehicleType,
				testTypes: [createMockTestType({ testTypeId: '1' })],
			});

			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectedTestResultState, testResult);

				actions$ = hot('-a', {
					a: testTypeIdChanged({
						testTypeId: '1',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: [],
						sectionsValue: undefined,
					}),
				});
			});
		});

		it('should return empty section templates if testTypeId doesnt apply to vehicleType', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '190' })],
			});

			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectQueryParams, { edit: 'true' });
				store.overrideSelector(selectedTestResultState, testResult);

				actions$ = hot('-a', {
					a: testTypeIdChanged({
						testTypeId: '190',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: [],
						sectionsValue: undefined,
					}),
				});
			});
		});

		it('should return empty section templates if testTypeId is known but not in master template and edit is true', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '39' })],
			});

			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectQueryParams, { edit: 'true' });
				store.overrideSelector(selectedTestResultState, testResult);

				actions$ = hot('-a', {
					a: testTypeIdChanged({
						testTypeId: '39',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: [],
						sectionsValue: undefined,
					}),
				});
			});
		});

		it('should return default section templates if testTypeId is known but not in master template and edit is false', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '39' })],
			});
			testScheduler.run(({ hot, expectObservable }) => {
				store.overrideSelector(selectQueryParams, { edit: 'false' });
				store.overrideSelector(selectedTestResultState, testResult);

				actions$ = hot('-a', {
					a: testTypeIdChanged({
						testTypeId: '39',
					}),
				});

				expectObservable(effects.generateSectionTemplatesAndtestResultToUpdate$).toBe('-(bc)', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(masterTpl.psv['default'] as Record<string, FormNode>),
						sectionsValue: { testTypes: [{ testTypeId: '39' }] } as unknown as TestResultSchema,
					}),
					c: updateResultOfTest(),
				});
			});
		});
	});

	describe('generateContingencyTestTemplatesAndtestResultToUpdate$', () => {
		beforeEach(() => {
			store.resetSelectors();
			vi.resetModules();
		});

		it('should dispatch templateSectionsChanged with new sections and test result', () => {
			const testResult = createMockTestResult({
				vehicleType: VehicleTypes.PSV,
				testTypes: [createMockTestType({ testTypeId: '1' })],
			});

			store.overrideSelector(testResultInEdit, testResult);

			testScheduler.run(({ hot, expectObservable }) => {
				actions$ = hot('-a', {
					a: contingencyTestTypeSelected({
						testType: '1',
					}),
				});

				expectObservable(effects.generateContingencyTestTemplatesAndtestResultToUpdate$).toBe('-b', {
					b: templateSectionsChanged({
						sectionTemplates: Object.values(
							contingencyTestTemplates.psv['testTypesGroup1'] as Record<string, FormNode>
						),
						sectionsValue: {
							bodyType: undefined,
							contingencyTestNumber: undefined,
							countryOfRegistration: '',
							createdById: undefined,
							createdByName: undefined,
							euVehicleCategory: EUVehicleCategory.M1,
							firstUseDate: null,
							lastUpdatedAt: undefined,
							lastUpdatedById: undefined,
							lastUpdatedByName: undefined,
							make: undefined,
							model: undefined,
							noOfAxles: undefined,
							numberOfSeats: undefined,
							numberOfWheelsDriven: undefined,
							odometerReading: 0,
							odometerReadingUnits: OdometerReadingUnits.KILOMETRES,
							preparerId: '',
							preparerName: '',
							reasonForCancellation: undefined,
							reasonForCreation: undefined,
							regnDate: undefined,
							source: undefined,
							shouldEmailCertificate: undefined,
							systemNumber: '',
							testEndTimestamp: '',
							testResultId: '',
							testStartTimestamp: '',
							testStationName: '',
							testStationPNumber: '',
							testStationType: 'atf',
							testStatus: undefined,
							testTypes: [
								{
									additionalCommentsForAbandon: null,
									additionalNotesRecorded: '',
									certificateLink: undefined,
									certificateNumber: '',
									customDefects: [],
									defects: [],
									deletionFlag: undefined,
									lastSeatbeltInstallationCheckDate: '',
									name: '',
									numberOfSeatbeltsFitted: 0,
									prohibitionIssued: false,
									reasonForAbandoning: '',
									seatbeltInstallationCheckDate: false,
									secondaryCertificateNumber: null,
									testExpiryDate: '',
									testResult: resultOfTestEnum.fail,
									testTypeEndTimestamp: '',
									testTypeId: '1',
									testTypeName: '',
									testTypeStartTimestamp: '',
								},
							],
							testerEmailAddress: '',
							testerName: '',
							testerStaffId: '',
							typeOfTest: TypeOfTest.CONTINGENCY,
							recalls: undefined,
							vehicleClass: null,
							vehicleConfiguration: undefined,
							vehicleSize: undefined,
							vehicleType: 'psv',
							vin: '',
							vrm: '',
							vtg15: {
								vtg15Required: null,
								unNumber: null,
								primaryHazardClassification: null,
								secondaryHazardClassification: null,
								media: [{ path: ' ', reason: 'Contingency test', type: 'failReason' }],
							},
						} as unknown as TestResultSchema,
					}),
				});
			});
		});
	});

	describe('createTestResult$$', () => {
		it('resolves the latest active tech record after a V2 test is abandoned', async () => {
			const testResult = mockTestResult();
			testResult.systemNumber = 'systemNumber01';
			testResult.testTypes[0].testTypeId = '95';
			testResult.testTypes[0].testResult = TestResults.ABANDONED;
			const cachedRecord = {
				systemNumber: testResult.systemNumber,
				createdTimestamp: '2026-08-20T07:31:53.334Z',
				techRecord_statusCode: StatusCodes.PROVISIONAL,
				techRecord_euVehicleCategory: null,
			};
			const updatedRecord = {
				...cachedRecord,
				createdTimestamp: '2026-08-20T08:31:53.334Z',
				techRecord_euVehicleCategory: 'n3',
			};
			store.overrideSelector(techRecord, cachedRecord as never);
			actions$ = of(createTestResultSuccess({ payload: { id: testResult.testResultId, changes: testResult } }));
			vi.spyOn(featureToggleService, 'shouldUseV2TestResults').mockReturnValue(true);
			const waitSpy = vi.spyOn(httpService, 'waitForTechRecord').mockReturnValue(of(updatedRecord as never));
			const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
			const dispatchSpy = vi.spyOn(store, 'dispatch');

			await firstValueFrom(effects.createTestResultSuccess$);

			expect(waitSpy).toHaveBeenCalledWith(testResult.systemNumber);
			expect(dispatchSpy).toHaveBeenCalledWith(setTestResultLoading({ loading: true }));
			expect(dispatchSpy).toHaveBeenCalledWith(setTestResultLoading({ loading: false }));
			expect(navigateSpy).toHaveBeenCalledWith([
				`/tech-records/${updatedRecord.systemNumber}/${updatedRecord.createdTimestamp}`,
			]);
		});

		it.each(['38', '142', '133', '999'])(
			'resolves the latest active record after V2 test type %s',
			async (testTypeId) => {
				const testResult = mockTestResult();
				testResult.systemNumber = 'systemNumber01';
				testResult.testTypes[0].testTypeId = testTypeId;
				testResult.testTypes[0].testResult = TestResults.PASS;
				const currentRecord = {
					systemNumber: testResult.systemNumber,
					createdTimestamp: '2026-08-20T08:31:53.334Z',
					techRecord_statusCode: StatusCodes.CURRENT,
				};
				actions$ = of(createTestResultSuccess({ payload: { id: testResult.testResultId, changes: testResult } }));
				vi.spyOn(featureToggleService, 'shouldUseV2TestResults').mockReturnValue(true);
				const waitSpy = vi.spyOn(httpService, 'waitForTechRecord').mockReturnValue(of(currentRecord as never));
				vi.spyOn(router, 'navigate').mockResolvedValue(true);

				await firstValueFrom(effects.createTestResultSuccess$);

				expect(waitSpy).toHaveBeenCalledWith(testResult.systemNumber);
			}
		);

		it('resolves the latest active record before navigating after a V2 first test', async () => {
			const testResult = mockTestResult();
			testResult.systemNumber = 'systemNumber01';
			testResult.testTypes[0].testTypeId = '41';
			testResult.testTypes[0].testResult = TestResults.PASS;
			const currentRecord = {
				systemNumber: testResult.systemNumber,
				createdTimestamp: '2026-08-19T12:00:00.000Z',
				techRecord_statusCode: StatusCodes.CURRENT,
			};
			actions$ = of(createTestResultSuccess({ payload: { id: testResult.testResultId, changes: testResult } }));
			vi.spyOn(featureToggleService, 'shouldUseV2TestResults').mockReturnValue(true);
			const waitSpy = vi.spyOn(httpService, 'waitForTechRecord').mockReturnValue(of(currentRecord as never));
			const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

			await firstValueFrom(effects.createTestResultSuccess$);

			expect(waitSpy).toHaveBeenCalledWith(testResult.systemNumber);
			expect(navigateSpy).toHaveBeenCalledWith([
				`/tech-records/${currentRecord.systemNumber}/${currentRecord.createdTimestamp}`,
			]);
		});

		it('keeps the existing wait behaviour outside the V2 first-test flow', async () => {
			const testResult = mockTestResult();
			testResult.systemNumber = 'systemNumber01';
			testResult.testTypes[0].testTypeId = '41';
			testResult.testTypes[0].testResult = TestResults.PASS;
			const provisionalRecord = {
				systemNumber: testResult.systemNumber,
				createdTimestamp: '2026-08-19T12:00:00.000Z',
				techRecord_statusCode: StatusCodes.PROVISIONAL,
			};
			actions$ = of(createTestResultSuccess({ payload: { id: testResult.testResultId, changes: testResult } }));
			vi.spyOn(featureToggleService, 'shouldUseV2TestResults').mockReturnValue(false);
			const waitSpy = vi.spyOn(httpService, 'waitForTechRecord').mockReturnValue(of(provisionalRecord as never));
			vi.spyOn(router, 'navigate').mockResolvedValue(true);

			await firstValueFrom(effects.createTestResultSuccess$);

			expect(waitSpy).toHaveBeenCalledWith(testResult.systemNumber);
		});

		it('should return createTestResultSuccess action on successfull API call', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResult: TestResultSchema = mockTestResult();
				// mock action to trigger effect
				actions$ = hot('-a--', { a: createTestResult({ value: testResult }) });
				// mock service call
				vi.spyOn(testResultsService, 'postTestResult').mockReturnValue(
					cold('---b|', { testResultId: testResult }) as unknown as Observable<{ testResultId: string }>
				);
				const dtoLayer = TestBed.inject(DTOLayer);

				// expect effect to return success action
				expectObservable(effects.createTestResult$).toBe('----b', {
					b: createTestResultSuccess({ payload: { id: testResult.testResultId, changes: testResult } }),
				});
				testScheduler.flush();
				expect(dtoLayer.transformCreatePayload).toHaveBeenCalledWith(testResult);
			});
		});

		it.each([
			[TestResults.FAIL, false],
			[TestResults.FAIL, true],
			[TestResults.PRS, false],
			[TestResults.PRS, true],
		])(
			'preserves a group 4 secondary certificate on creation with %s and DTO transformations enabled=%s',
			async (outcome, enabled) => {
				const testResult = createMockTestResult({
					testTypes: [
						createMockTestType({ testTypeId: '147', testResult: outcome, secondaryCertificateNumber: 'stale' }),
					],
				});
				vi.spyOn(featureToggleService, 'isFeatureEnabled').mockReturnValue(enabled);
				const post = vi.spyOn(testResultsService, 'postTestResult').mockReturnValue(of({ testResultId: '1' }));
				actions$ = of(createTestResult({ value: testResult }));

				await firstValueFrom(effects.createTestResult$);

				expect(post).toHaveBeenCalledOnce();
				expect(post.mock.calls[0][0].testTypes[0].secondaryCertificateNumber).toBe('stale');
				expect(testResult.testTypes[0].secondaryCertificateNumber).toBe('stale');
			}
		);

		it('should return createTestResultFailed', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResult: TestResultSchema = mockTestResult();
				actions$ = hot('-a--', { a: createTestResult({ value: testResult }) });

				const expectedError = new HttpErrorResponse({
					status: 500,
					statusText: 'Internal server error',
				});

				vi.spyOn(testResultsService, 'postTestResult').mockReturnValue(cold('---#|', {}, expectedError));

				expectObservable(effects.createTestResult$).toBe('----b', {
					b: createTestResultFailed({ errors: [] }),
				});
			});
		});

		it('should return createTestResultFailed and add validation errors', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResult: TestResultSchema = mockTestResult();
				actions$ = hot('-a--', { a: createTestResult({ value: testResult }) });

				const expectedError = new HttpErrorResponse({
					status: 400,
					error: { errors: ['"name" is missing', '"age" is missing', 'random error'] },
				});

				vi.spyOn(testResultsService, 'postTestResult').mockReturnValue(cold('---#|', {}, expectedError));

				const expectedErrors: GlobalError[] = [
					{ error: '"name" is missing', anchorLink: 'name' },
					{ error: '"age" is missing', anchorLink: 'age' },
					{ error: 'random error', anchorLink: '' },
				];

				expectObservable(effects.createTestResult$).toBe('----b', {
					b: createTestResultFailed({ errors: expectedErrors }),
				});
			});
		});

		it('should return createTestResultFailed and add a validation error', () => {
			testScheduler.run(({ hot, cold, expectObservable }) => {
				const testResult: TestResultSchema = mockTestResult();
				actions$ = hot('-a--', { a: createTestResult({ value: testResult }) });

				const expectedError = new HttpErrorResponse({
					status: 400,
					error: 'Certificate number not present on TIR test type',
				});

				vi.spyOn(testResultsService, 'postTestResult').mockReturnValue(cold('---#|', {}, expectedError));

				const expectedErrors: GlobalError[] = [{ error: 'Certificate number not present on TIR test type' }];

				expectObservable(effects.createTestResult$).toBe('----b', {
					b: createTestResultFailed({ errors: expectedErrors }),
				});
			});
		});
	});

	describe('getRecalls$', () => {
		it('should return getRecallsSuccess action on a successful API call', () => {
			const recalls: RecallsSchema = { hasRecall: true, manufacturer: 'Ford' };

			const vin = '12345678901234567';

			testScheduler.run(({ hot, cold, expectObservable }) => {
				// mock action to trigger effect
				actions$ = hot('-a--', { a: getRecalls({ vin }) });

				// mock service call
				vi.spyOn(httpService, 'getRecalls').mockReturnValue(cold('--a|', { a: recalls }));

				// expect effect to return success action
				expectObservable(effects.onGetRecalls$).toBe('---b', {
					b: getRecallsSuccess({ vin, recalls }),
				});
			});
		});

		it('should return getRecallsFailed action on API error', () => {
			const vin = '12345678901234567';

			testScheduler.run(({ hot, cold, expectObservable }) => {
				actions$ = hot('-a--', { a: getRecalls({ vin }) });

				const expectedError = new Error('Bad Gateway');

				vi.spyOn(httpService, 'getRecalls').mockReturnValue(cold('--#|', {}, expectedError));

				expectObservable(effects.onGetRecalls$).toBe('---b', {
					b: getRecallsFailure({ vin, error: 'Bad Gateway' }),
				});
			});
		});

		it('should keep the shared form in sync when recalls load in the background', () => {
			const recalls: RecallsSchema = { hasRecall: true, manufacturer: 'Ford' };

			testScheduler.run(({ hot, flush }) => {
				actions$ = hot('-a', { a: getRecallsSuccess({ vin: '12345678901234567', recalls }) });

				effects.onGetRecallsSuccess$.subscribe();
				flush();
			});

			expect(effects['testService'].model().recalls).toEqual(recalls);
		});

		it('should patch recalls into a test result that is already being edited', () => {
			const recalls: RecallsSchema = { hasRecall: true, manufacturer: 'Ford' };
			store.overrideSelector(testResultInEdit, mockTestResult());

			testScheduler.run(({ hot, expectObservable }) => {
				actions$ = hot('-a', { a: getRecallsSuccess({ vin: '12345678901234567', recalls }) });

				expectObservable(effects.onGetRecallsSuccess$).toBe('-b', {
					b: patchEditingTestResult({ testResult: { recalls } }),
				});
			});
		});
	});

	describe('onEnterTestCreateOrAmend', () => {
		it.each([testTypeIdChanged({ testTypeId: '65' }), editingTestResultV2({ testTypeId: '59' })])(
			'should clear the shared test form and its interaction state for $type',
			(action) => {
				const testService = TestBed.inject(TestService);
				testService.patch({
					vin: 'VIN00000001',
					vrm: 'AB12CDE',
					bodyType: { code: 'b', description: 'Box' },
					vtg15: { vtg15Required: false, unNumber: '0123' },
				});
				testService.form.vin().markAsTouched();
				testService.form.vin().markAsDirty();

				testScheduler.run(({ hot, flush }) => {
					actions$ = hot('-a', { a: action });

					effects.onEnterTestCreateOrAmend.subscribe();

					flush();
				});

				expect(testService.model()).toMatchObject({
					vin: '',
					vrm: null,
					bodyType: { code: '', description: '' },
					vtg15: { vtg15Required: null, unNumber: null },
				});
				expect(testService.form.vin().touched()).toBe(false);
				expect(testService.form.vin().dirty()).toBe(false);
			}
		);
	});

	describe('updateTestRecordSuccess$', () => {
		it('should navigate to test record page', () => {
			const spy = vi.spyOn(router, 'navigate');
			const routeParams = {
				systemNumber: '123456789',
				createdTimestamp: '2022-01-01T00:00:00.000Z',
				testResultId: '123456789',
				testNumber: '123456789',
			};

			store.overrideSelector(selectRouteNestedParams, routeParams);

			testScheduler.run(({ hot, flush }) => {
				actions$ = hot('-a', {
					a: updateTestResultSuccess({
						payload: { id: '123456789', changes: {} as Partial<TestResultSchema> },
					}),
				});

				effects.updateTestResultSuccess.subscribe();

				flush();

				expect(spy).toHaveBeenCalledWith([
					'tech-records',
					routeParams.systemNumber,
					routeParams.createdTimestamp,
					'test-records',
					'test-result',
					routeParams.testResultId,
					routeParams.testNumber,
				]);
			});
		});
	});
});
