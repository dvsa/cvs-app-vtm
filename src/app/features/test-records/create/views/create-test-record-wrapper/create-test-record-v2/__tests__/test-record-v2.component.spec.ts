import { GlobalErrorComponent } from '@/src/app/core/components/global-error/global-error.component';
import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { GlobalWarningService } from '@/src/app/core/components/global-warning/global-warning.service';
import { UserService } from '@/src/app/services/user-service/user-service';
import { initialAppState } from '@/src/app/store';
import { techRecord } from '@/src/app/store/technical-records';
import {
	editingTestResultV2,
	patchEditingTestResult,
	selectRecallsState,
	testResultInEdit,
	toEditOrNotToEdit,
} from '@/src/app/store/test-records';
import { HttpErrorResponse, HttpResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { importProvidersFrom } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestStatus } from '@dvsa/cvs-type-definitions/types/v1/enums/testStatus.enum.js';
import { TestResultSchema, TestResultTestTypeSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { environment } from '@environments/environment';
import { InterceptorModule } from '@interceptors/interceptor.module';
import { createMockTestResult } from '@mocks/test-result.mock';
import { createMockTestType } from '@mocks/test-type.mock';
import { Modes } from '@models/modes.enum';
import { TypeOfTest } from '@models/test-results/typeOfTest.enum';
import { StatusCodes, VehicleTypes } from '@models/vehicle-tech-record.model';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { DocumentsService } from '@services/documents/documents.service';
import { HttpService } from '@services/http/http.service';
import { ResultOfTestService } from '@services/result-of-test/result-of-test.service';
import { TestRecordsService } from '@services/test-records/test-records.service';
import { ADR_FAILURE_PART_9, ADR_FAILURE_ROADWORTHINESS } from '@services/test/test-result-form.model';
import { TestService } from '@services/test/test.service';
import { globalErrorState } from '@store/global-error/global-error-service.reducer';
import { addSectionStateFromGlobalError } from '@store/technical-records';
import { EMPTY, Observable, ReplaySubject, of, throwError } from 'rxjs';
import { TestRecordV2Component } from '../test-record-v2.component';

const MockUserService = {
	roles$: EMPTY,
	getUserName$: vi.fn().mockReturnValue(new Observable()),
	user: vi.fn().mockReturnValue({ name: 'Tester', oid: '123' }),
	userEmail: vi.fn().mockReturnValue('tester@example.com'),
};

describe('TestRecordV2Component', () => {
	let fixture: ComponentFixture<TestRecordV2Component>;
	let component: TestRecordV2Component;
	let store: MockStore;
	let globalWarningService: GlobalWarningService;
	let actions$: ReplaySubject<Action>;
	let testRecordsService: TestRecordsService;
	let testService: TestService;

	beforeEach(async () => {
		actions$ = new ReplaySubject(1);

		await TestBed.configureTestingModule({
			imports: [TestRecordV2Component],
			providers: [
				provideMockStore({ initialState: initialAppState }),
				provideRouter([]),
				provideHttpClient(withInterceptorsFromDi()),
				provideHttpClientTesting(),
				importProvidersFrom(InterceptorModule),
				{ provide: Actions, useValue: actions$ },
				{ provide: UserService, useValue: MockUserService },
			],
		}).compileComponents();

		store = TestBed.inject(MockStore);
		globalWarningService = TestBed.inject(GlobalWarningService);
		testRecordsService = TestBed.inject(TestRecordsService);
		testService = TestBed.inject(TestService);
		testService.isAbandoning.set(false);
		testService.initialMode.set(Modes.EDIT);
		testService.mode.set(Modes.EDIT);
		fixture = TestBed.createComponent(TestRecordV2Component);
		component = fixture.componentInstance;
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	describe('ADR failure review and abandonment', () => {
		const fields = [
			{ key: 'part9DocumentationNotes', label: 'Documentation' },
			{ key: 'part9DeclarationsNotes', label: 'Declarations' },
			{ key: 'part9VehicleNotes', label: 'Vehicle' },
		] as const;

		beforeEach(() => {
			const result = createMockTestResult({
				vehicleType: VehicleTypes.HGV,
				testTypes: [createMockTestType({ testTypeId: '59', testResult: TestResults.FAIL })],
			});
			store.overrideSelector(toEditOrNotToEdit, result);
			store.overrideSelector(testResultInEdit, result);
			store.refreshState();
			fixture.detectChanges();
			testService.patch({
				...result,
				contingencyTestNumber: '123456',
				countryOfRegistration: 'gb',
				odometerReading: 100,
				odometerReadingUnits: 'miles',
				reasonForCreation: 'Contingency',
				testStationPNumber: 'P12345',
				testerStaffId: '12345',
				testTypes: [
					{
						...result.testTypes[0],
						testTypeStartTimestamp: '2025-01-01T10:00:00.000Z',
						testTypeEndTimestamp: '2025-01-01T10:30:00.000Z',
					},
				],
			});
			fixture.detectChanges();
		});

		it.each(['review', 'abandon'] as const)(
			'blocks %s with individual field errors until every explanation is corrected',
			(action) => {
				const adr = testService.testType.adrFail;
				adr.reasons().value.set([ADR_FAILURE_PART_9]);
				for (const { key } of fields) adr[key]().value.set('x'.repeat(1001));
				fixture.detectChanges();
				const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
				const proceed = () => (action === 'review' ? component.onReview() : component.onMarkAsAbandoned());

				proceed();
				fixture.detectChanges();
				expect(testService.mode()).toBe(Modes.EDIT);
				expect(setErrors.mock.lastCall?.[0]).toEqual(
					expect.arrayContaining(
						fields.map(({ key, label }) => ({
							error: `${label} must be less than or equal to 1000 characters`,
							anchorLink: key,
							accordion: 'test',
						}))
					)
				);
				for (const { key, label } of fields) {
					const textarea = fixture.nativeElement.querySelector(`#${key}`) as HTMLTextAreaElement;
					expect(textarea.classList.contains('govuk-textarea--error')).toBe(true);
					expect(textarea.getAttribute('aria-invalid')).toBe('true');
					expect(fixture.nativeElement.textContent).toContain(`${label} must be less than or equal to 1000 characters`);
				}

				adr.part9DocumentationNotes().value.set('x'.repeat(1000));
				proceed();
				expect(testService.mode()).toBe(Modes.EDIT);
				expect(setErrors.mock.lastCall?.[0]).not.toEqual(
					expect.arrayContaining([expect.objectContaining({ anchorLink: 'part9DocumentationNotes' })])
				);
				adr.part9DeclarationsNotes().value.set('x'.repeat(1000));
				adr.part9VehicleNotes().value.set('x'.repeat(1000));
				proceed();
				expect(testService.mode()).toBe(action === 'review' ? Modes.SUMMARY : Modes.ABANDON);
			}
		);

		it.each(fields)('reports only the exceeded $label field', ({ key, label }) => {
			const adr = testService.testType.adrFail;
			adr.reasons().value.set([ADR_FAILURE_PART_9]);
			adr[key]().value.set('x'.repeat(1001));
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onReview();
			expect(testService.mode()).toBe(Modes.EDIT);
			const explanationErrors = setErrors.mock.lastCall?.[0].filter((error) =>
				fields.some((field) => field.key === error.anchorLink)
			);
			expect(explanationErrors).toEqual([
				{
					error: `${label} must be less than or equal to 1000 characters`,
					anchorLink: key,
					accordion: 'test',
				},
			]);
		});

		it.each([
			{ scenario: 'no failure reason', reasons: [], expected: undefined },
			{ scenario: 'Part 9 without an explanation', reasons: [ADR_FAILURE_PART_9], expected: undefined },
			{
				scenario: 'both failure reasons without an explanation',
				reasons: [ADR_FAILURE_ROADWORTHINESS, ADR_FAILURE_PART_9],
				expected: undefined,
			},
			{
				scenario: 'roadworthiness alone',
				reasons: [ADR_FAILURE_ROADWORTHINESS],
				expected: { isRwtStandardFailure: true, isPart9Failure: false },
			},
		])('allows abandonment with $scenario', ({ reasons, expected }) => {
			testService.testType.adrFail.reasons().value.set(reasons);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			let storedResult = testService.value();
			vi.spyOn(component as never, 'testResult').mockImplementation(() => storedResult);
			vi.spyOn(testRecordsService, 'updateEditingTestResult').mockImplementation((value) => {
				storedResult = value;
			});
			vi.spyOn(TestBed.inject(ResultOfTestService), 'toggleAbandoned').mockImplementation((result) => {
				storedResult = { ...storedResult, testTypes: [{ ...storedResult.testTypes[0], testResult: result }] };
			});
			const create = vi.spyOn(testRecordsService, 'createTestResult').mockImplementation();

			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
			expect(setErrors).not.toHaveBeenCalled();
			testService.testType.reasonForAbandoning().value.set(['Abandoned at presenter request']);
			component.onAbandon();
			expect(create).toHaveBeenCalledOnce();
			const submitted = create.mock.calls[0][0].testTypes[0];
			expect(submitted.testResult).toBe(TestResults.ABANDONED);
			expect(submitted.adrFail).toEqual(expected);
			if (!expected) expect(submitted).not.toHaveProperty('adrFail');
		});

		it('keeps the existing Notes length validation during abandonment', () => {
			testService.testType.adrFail.reasons().value.set([ADR_FAILURE_PART_9]);
			testService.testType.additionalNotesRecorded().value.set('x'.repeat(501));
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors.mock.lastCall?.[0]).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						error: 'Additional Notes must be less than or equal to 500 characters',
						anchorLink: 'additionalNotesRecorded',
					}),
				])
			);
			testService.testType.additionalNotesRecorded().value.set('x'.repeat(500));
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
		});

		it('retains the selected explanations and notes in the submitted abandoned result', () => {
			const adr = testService.testType.adrFail;
			adr.reasons().value.set([ADR_FAILURE_ROADWORTHINESS, ADR_FAILURE_PART_9]);
			adr.part9DocumentationNotes().value.set('x'.repeat(1000));
			adr.part9DeclarationsNotes().value.set('Declaration');
			adr.part9VehicleNotes().value.set('Vehicle');
			testService.testType.additionalNotesRecorded().value.set('n'.repeat(500));
			let storedResult = testService.value();
			vi.spyOn(component as never, 'testResult').mockImplementation(() => storedResult);
			vi.spyOn(testRecordsService, 'updateEditingTestResult').mockImplementation((value) => {
				storedResult = value;
			});
			vi.spyOn(TestBed.inject(ResultOfTestService), 'toggleAbandoned').mockImplementation((result) => {
				storedResult = { ...storedResult, testTypes: [{ ...storedResult.testTypes[0], testResult: result }] };
			});
			const create = vi.spyOn(testRecordsService, 'createTestResult').mockImplementation();

			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
			testService.testType.reasonForAbandoning().value.set(['Abandoned at presenter request']);
			component.onAbandon();

			expect(create).toHaveBeenCalledWith(
				expect.objectContaining({
					testTypes: [
						expect.objectContaining({
							testResult: TestResults.ABANDONED,
							additionalNotesRecorded: 'n'.repeat(500),
							adrFail: {
								isRwtStandardFailure: true,
								isPart9Failure: true,
								part9DocumentationNotes: 'x'.repeat(1000),
								part9DeclarationsNotes: 'Declaration',
								part9VehicleNotes: 'Vehicle',
							},
						}),
					],
				})
			);
		});

		it('reopens the Test accordion and focuses each linked explanation', () => {
			const adr = testService.testType.adrFail;
			adr.reasons().value.set([ADR_FAILURE_PART_9]);
			for (const { key } of fields) adr[key]().value.set('x'.repeat(1001));
			fixture.detectChanges();
			const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onReview();
			fixture.detectChanges();
			store.overrideSelector(globalErrorState, errors.mock.lastCall?.[0] ?? []);
			store.refreshState();
			const summary = TestBed.createComponent(GlobalErrorComponent);
			summary.detectChanges();
			document.body.appendChild(fixture.nativeElement);
			const dispatch = vi.spyOn(store, 'dispatch');
			vi.useFakeTimers();
			try {
				for (const { key } of fields) {
					expect(document.contains(fixture.nativeElement.querySelector(`#${key}`))).toBe(true);
					const toggle = fixture.nativeElement.querySelector('#accordion-control-test') as HTMLButtonElement;
					if (toggle.getAttribute('aria-expanded') === 'true') toggle.click();
					fixture.detectChanges();
					(summary.nativeElement.querySelector(`#${key}-global-error`) as HTMLAnchorElement).click();
					expect(dispatch).toHaveBeenCalledWith(addSectionStateFromGlobalError({ section: 'test' }));
					actions$.next(addSectionStateFromGlobalError({ section: 'test' }));
					fixture.detectChanges();
					vi.advanceTimersByTime(100);
					expect(toggle.getAttribute('aria-expanded')).toBe('true');
					expect(document.activeElement).toBe(fixture.nativeElement.querySelector(`#${key}`));
				}
			} finally {
				vi.useRealTimers();
				summary.destroy();
				fixture.nativeElement.remove();
			}
		});
	});

	describe('ADRII history', () => {
		const showFailedAdr = (overrides: Partial<TestResultTestTypeSchema> = {}) => {
			const result = createMockTestResult({
				vehicleType: VehicleTypes.HGV,
				vin: 'VIN123',
				testTypes: [
					createMockTestType({
						testTypeId: '59',
						testResult: TestResults.FAIL,
						testNumber: 'A12B12345',
						testAnniversaryDate: '2025-01-01',
						adrFail: { isRwtStandardFailure: true, isPart9Failure: false },
						...overrides,
					}),
				],
			});
			store.overrideSelector(toEditOrNotToEdit, result);
			store.overrideSelector(testResultInEdit, result);
			store.refreshState();
			testService.mode.set(Modes.VIEW);
			testService.initialMode.set(Modes.VIEW);
			fixture.detectChanges();
			return result;
		};

		it('retrieves a failed ADR certificate by test number and VIN', () => {
			const result = showFailedAdr();
			const download = vi
				.spyOn(TestBed.inject(HttpService), 'getDocument')
				.mockReturnValue(of(new HttpResponse({ body: 'pdf' })));
			const open = vi.spyOn(TestBed.inject(DocumentsService), 'openDocumentFromResponse').mockImplementation(() => {});
			const link = fixture.nativeElement.querySelector('#test-adrii-link') as HTMLAnchorElement;
			expect(link.textContent?.trim()).toBe('Download ADRII');
			const certificateCell = fixture.nativeElement.querySelector('#test-certificate') as HTMLElement;
			const adrCell = fixture.nativeElement.querySelector('#test-adrii') as HTMLElement;
			expect(certificateCell.textContent?.trim()).toBe('-');
			expect(certificateCell.querySelector('a')).toBeNull();
			expect(adrCell.parentElement?.previousElementSibling).toBe(certificateCell.parentElement);
			expect(adrCell.parentElement?.querySelector('dt')?.textContent?.trim()).toBe(
				'ADRII (Notification of refusal of a certificate of approval):'
			);
			link.click();
			expect(download).toHaveBeenCalledWith(
				new Map([
					['testNumber', 'A12B12345'],
					['vinNumber', result.vin],
				]),
				{ handleErrorsLocally: true }
			);
			expect(open).toHaveBeenCalledWith(`A12B12345_${result.vin}`, 'pdf', 'pdf');
		});

		it.each([
			{ isRwtStandardFailure: true, isPart9Failure: false },
			{ isRwtStandardFailure: false, isPart9Failure: true },
			{ isRwtStandardFailure: true, isPart9Failure: true },
		])('shows the ADRII link for recorded failure reasons %o', (adrFail) => {
			showFailedAdr({ adrFail });
			expect(fixture.nativeElement.querySelector('#test-adrii-link')?.textContent.trim()).toBe('Download ADRII');
		});

		it.each([
			{ label: 'missing reasons', overrides: { adrFail: undefined } },
			{ label: 'no selected reasons', overrides: { adrFail: { isRwtStandardFailure: false, isPart9Failure: false } } },
			{ label: 'a passed test', overrides: { testResult: TestResults.PASS } },
			{ label: 'an abandoned test', overrides: { testResult: TestResults.ABANDONED } },
			{ label: 'a non ADR test', overrides: { testTypeId: '201' } },
		])('does not show the ADRII link for $label', ({ overrides }) => {
			showFailedAdr(overrides);
			expect(fixture.nativeElement.querySelector('#test-adrii')).toBeNull();
		});

		it('keeps the existing certificate value in its own row', () => {
			showFailedAdr({ certificateNumber: 'EXISTING-CERT' });
			expect(fixture.nativeElement.querySelector('#test-certificate').textContent.trim()).toBe('EXISTING-CERT');
			expect(fixture.nativeElement.querySelector('#test-adrii-link')?.textContent.trim()).toBe('Download ADRII');
		});

		it('does not show the ADRII row for a cancelled result', () => {
			const result = { ...showFailedAdr(), testStatus: TestStatus.CANCELLED };
			store.overrideSelector(toEditOrNotToEdit, result);
			store.overrideSelector(testResultInEdit, result);
			store.refreshState();
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('#test-adrii')).toBeNull();
		});

		it('reports a missing certificate and hides the link on review', () => {
			showFailedAdr();
			vi.spyOn(TestBed.inject(HttpService), 'getDocument').mockReturnValue(
				throwError(() => new HttpErrorResponse({ status: 404 }))
			);
			const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			(fixture.nativeElement.querySelector('#test-adrii-link') as HTMLAnchorElement).click();
			expect(errors).toHaveBeenCalledWith([
				{
					error:
						'Certificate could not be found. Try again later or contact the IT Service Desk if this issue keeps happening.',
					anchorLink: '',
				},
			]);
			testService.mode.set(Modes.SUMMARY);
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('#test-adrii')).toBeNull();
		});

		it('reports unexpected document retrieval errors', () => {
			showFailedAdr();
			vi.spyOn(TestBed.inject(HttpService), 'getDocument').mockReturnValue(
				throwError(() => new HttpErrorResponse({ status: 500 }))
			);
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			(fixture.nativeElement.querySelector('#test-adrii-link') as HTMLAnchorElement).click();
			expect(errors).toHaveBeenCalledWith([
				{
					error: 'Certificate could not be downloaded. Try again later or contact the IT Service Desk.',
					anchorLink: '',
				},
			]);
		});

		it('keeps the history page usable after an intercepted ADRII 500 response', () => {
			showFailedAdr();
			const router = TestBed.inject(Router);
			const navigate = vi.spyOn(router, 'navigateByUrl');
			const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			const open = vi.spyOn(TestBed.inject(DocumentsService), 'openDocumentFromResponse').mockImplementation(() => {});
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const http = TestBed.inject(HttpTestingController);
			const link = fixture.nativeElement.querySelector('#test-adrii-link') as HTMLAnchorElement;

			link.click();
			http
				.expectOne((request) => request.url === `${environment.VTM_API_URI}/v1/document-retrieval`)
				.flush('error', {
					status: 500,
					statusText: 'Internal Server Error',
				});
			expect(navigate).not.toHaveBeenCalled();
			expect(errors).toHaveBeenCalledWith([
				{
					error: 'Certificate could not be downloaded. Try again later or contact the IT Service Desk.',
					anchorLink: '',
				},
			]);
			expect(fixture.nativeElement.querySelector('#test-adrii-link')).toBe(link);

			link.click();
			http.expectOne((request) => request.url === `${environment.VTM_API_URI}/v1/document-retrieval`).flush('pdf');
			expect(open).toHaveBeenCalledWith('A12B12345_VIN123', 'pdf', 'pdf');
			http.verify();
		});

		it('shows the ADRII not-found message when the interceptor receives a 404', () => {
			showFailedAdr();
			const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
			const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			const http = TestBed.inject(HttpTestingController);
			(fixture.nativeElement.querySelector('#test-adrii-link') as HTMLAnchorElement).click();
			http
				.expectOne((request) => request.url === `${environment.VTM_API_URI}/v1/document-retrieval`)
				.flush('error', {
					status: 404,
					statusText: 'Not Found',
				});
			expect(navigate).not.toHaveBeenCalled();
			expect(errors).toHaveBeenCalledWith([
				{
					error:
						'Certificate could not be found. Try again later or contact the IT Service Desk if this issue keeps happening.',
					anchorLink: '',
				},
			]);
			http.verify();
		});

		it('preserves interceptor redirection for legacy document requests', () => {
			const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
			const http = TestBed.inject(HttpTestingController);
			const subscription = TestBed.inject(HttpService)
				.getDocument(new Map())
				.subscribe({ error: () => {} });
			http
				.expectOne((request) => request.url === `${environment.VTM_API_URI}/v1/document-retrieval`)
				.flush('error', {
					status: 500,
					statusText: 'Internal Server Error',
				});
			expect(navigate).toHaveBeenCalledWith('error');
			subscription.unsubscribe();
			http.verify();
		});

		it.each([Modes.VIEW, Modes.AMEND])('requests preservation when V2 loads an existing result in %s mode', (mode) => {
			const result = createMockTestResult({
				vehicleType: VehicleTypes.HGV,
				testTypes: [createMockTestType({ testTypeId: '59', testAnniversaryDate: '2025-01-01' })],
			});
			store.overrideSelector(toEditOrNotToEdit, result);
			store.overrideSelector(testResultInEdit, undefined);
			store.refreshState();
			testService.mode.set(mode);
			testService.initialMode.set(mode);
			const dispatch = vi.spyOn(store, 'dispatch');
			fixture.detectChanges();
			expect(dispatch).toHaveBeenCalledWith(editingTestResultV2({ testTypeId: '59' }));
		});
	});

	it('submits V2 amendments without changing the stored result', () => {
		const result = createMockTestResult({
			testTypes: [
				createMockTestType({
					testTypeId: '39',
					testAnniversaryDate: '2027-11-09',
					modType: { code: 'p', description: '' },
					modificationTypeUsed: 'stale',
					particulateTrapFitted: 'filter',
				}),
			],
		});
		const original = structuredClone(result);
		vi.spyOn(component as never, 'testResult').mockReturnValue(result as never);
		const update = vi.spyOn(testRecordsService, 'updateTestResult').mockImplementation();

		component.amendTestResult();

		expect(update).toHaveBeenCalledOnce();
		const submitted = update.mock.calls[0][0];
		expect(submitted.testTypes[0].modType).toEqual({ code: 'p', description: '' });
		expect(submitted.testTypes[0].modificationTypeUsed).toBe('stale');
		expect(submitted.testTypes[0].particulateTrapFitted).toBe('filter');
		expect(submitted.testTypes[0].testAnniversaryDate).toBe('2027-11-09');
		expect(result).toEqual(original);
	});

	it('should initialise the selected test type when the create page opens', () => {
		testService.initialMode.set(Modes.EDIT);
		vi.spyOn(component as never, 'testTypeId').mockReturnValue('94');
		const selectSpy = vi.spyOn(testRecordsService, 'contingencyTestTypeSelected').mockImplementation();

		component.ngOnInit();

		expect(selectSpy).toHaveBeenCalledTimes(1);
		expect(selectSpy).toHaveBeenCalledWith('94');
	});

	it.each(['143', '144', '148', '150', '151', '176', '178', '179', '181', '182'])(
		'defaults a new contingency test %s to pass',
		async (testTypeId) => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				testTypes: [{ testTypeId }],
			} as TestResultSchema);
			store.refreshState();

			fixture.detectChanges();
			await fixture.whenStable();
			fixture.detectChanges();

			expect(testService.testType.testResult().value()).toBe(TestResults.PASS);
			const passRadio = fixture.nativeElement.querySelector('#testResult-pass-radio') as HTMLInputElement | null;
			expect(passRadio?.checked).toBe(true);
			expect(fixture.nativeElement.querySelector('#secondaryCertificateNumber')).toBeTruthy();
		}
	);

	it('defaults another contingency group to pass', () => {
		store.overrideSelector(toEditOrNotToEdit, {
			vehicleType: 'psv',
			testTypes: [{ testTypeId: '147' }],
		} as TestResultSchema);
		store.refreshState();

		component.prepopulateForm();

		expect(testService.testType.testResult().value()).toBe(TestResults.PASS);
	});

	it.each([TestResults.FAIL, TestResults.PRS, TestResults.ABANDONED])(
		'preserves an existing %s result when opening a contingency draft',
		(result) => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				testTypes: [{ testTypeId: '143', testResult: result }],
			} as TestResultSchema);
			store.refreshState();

			fixture.detectChanges();

			expect(testService.testType.testResult().value()).toBe(result);
		}
	);

	it.each([
		{ mode: Modes.AMEND, typeOfTest: TypeOfTest.CONTINGENCY },
		{ mode: Modes.VIEW, typeOfTest: TypeOfTest.CONTINGENCY },
		{ mode: Modes.EDIT, typeOfTest: TypeOfTest.DESK_BASED },
	])('does not default a missing result in $mode mode for $typeOfTest tests', ({ mode, typeOfTest }) => {
		store.overrideSelector(toEditOrNotToEdit, {
			vehicleType: 'psv',
			typeOfTest,
			testTypes: [{ testTypeId: '143' }],
		} as TestResultSchema);
		store.refreshState();
		testService.initialMode.set(mode);
		testService.mode.set(mode);

		component.prepopulateForm();

		expect(testService.testType.testResult().value()).toBeNull();
	});

	it('uses the selected test type to avoid defaulting a desk-based test before its draft is populated', () => {
		store.overrideSelector(toEditOrNotToEdit, {
			vehicleType: 'psv',
			testTypes: [{ testTypeId: '143' }],
		} as TestResultSchema);
		store.refreshState();
		vi.spyOn(component, 'testType').mockReturnValue({
			id: '143',
			name: 'Test',
			forVehicleType: ['psv'],
			typeOfTest: TypeOfTest.DESK_BASED,
		});

		component.prepopulateForm();

		expect(testService.testType.testResult().value()).toBeNull();
	});

	it('should apply recalls prefetched by the v2 search flow when the create page opens', () => {
		const vin = '12345678901234567';
		const recalls = { hasRecall: true, manufacturer: 'Ford' };
		testService.initialMode.set(Modes.EDIT);
		vi.spyOn(component as never, 'testTypeId').mockReturnValue('94');
		vi.spyOn(testRecordsService, 'contingencyTestTypeSelected').mockImplementation();
		store.overrideSelector(techRecord, { vin } as never);
		store.overrideSelector(selectRecallsState, { recalls, vin, loading: false });
		const dispatchSpy = vi.spyOn(store, 'dispatch');

		component.ngOnInit();

		expect(component.form.recalls().value()).toEqual(recalls);
		expect(dispatchSpy).toHaveBeenCalledWith(patchEditingTestResult({ testResult: { recalls } }));
	});

	describe('amending a test because the test type was incorrect', () => {
		const existingTest = {
			testResultId: 'test-result-id',
			vin: 'VIN00000001',
			approvalCertificate: [{ type: 'image', path: 'test-result-id/iac/certificate.jpg' }],
			testTypes: [
				{
					testTypeId: '95',
					testTypeName: 'First test',
					testNumber: 'T12345678',
					testCode: 'FFV2',
					createdAt: '2026-09-01T09:00:00.000Z',
				},
			],
		} as TestResultSchema;

		beforeEach(() => {
			testService.initialMode.set(Modes.AMEND);
			testService.mode.set(Modes.AMEND);
			vi.spyOn(component as never, 'testResult').mockReturnValue(existingTest as never);
			vi.spyOn(component as never, 'testResultInEdit').mockReturnValue(existingTest as never);
			vi.spyOn(component as never, 'testTypeId').mockReturnValue('65' as never);
			vi.spyOn(component as never, 'testType').mockReturnValue({ id: '65', name: 'Paid first test retest' } as never);
			// `testTypeIdChanged` blanks the shared form via an effect; emulate that side effect here.
			vi.spyOn(testRecordsService, 'testTypeChange').mockImplementation(() => {
				testService.resetForm();
			});
		});

		it('should keep the existing test details once the shared form has been reset', () => {
			component.ngOnInit();

			const value = testService.value();
			expect(value.vin).toBe('VIN00000001');
			expect(value.testTypes[0].testNumber).toBe('T12345678');
			expect(value.testTypes[0].testCode).toBe('FFV2');
			expect(value.testTypes[0].createdAt).toBe('2026-09-01T09:00:00.000Z');
			expect(value.approvalCertificate).toEqual(existingTest.approvalCertificate);
		});

		it('should stamp the newly selected test type onto the form', () => {
			component.ngOnInit();

			const testType = testService.value().testTypes[0];
			expect(testType.testTypeId).toBe('65');
			expect(testType.testTypeName).toBe('Paid first test retest');
			expect(testType.name).toBe('Paid first test retest');
		});

		it('should mirror the restored form into the store without waiting for the debounced sync', () => {
			const updateSpy = vi.spyOn(testRecordsService, 'updateEditingTestResult');

			component.ngOnInit();

			expect(updateSpy).toHaveBeenCalledTimes(1);
			expect(updateSpy.mock.calls[0][0].testTypes[0].testTypeId).toBe('65');
			expect(updateSpy.mock.calls[0][0].vin).toBe('VIN00000001');
			expect(updateSpy.mock.calls[0][0].approvalCertificate).toEqual(existingTest.approvalCertificate);
		});
	});

	describe('store mirror', () => {
		it.each([Modes.EDIT, Modes.AMEND])('debounces the latest form value in %s mode', (mode) => {
			vi.useFakeTimers();
			try {
				testService.mode.set(mode);
				vi.spyOn(component as never, 'testResultInEdit').mockReturnValue({ testTypes: [{}] } as never);
				const updateSpy = vi.spyOn(testRecordsService, 'updateEditingTestResult');
				fixture.detectChanges();
				TestBed.flushEffects();
				vi.advanceTimersByTime(100);
				updateSpy.mockClear();

				testService.patch({ reasonForCreation: 'First' });
				TestBed.flushEffects();
				vi.advanceTimersByTime(99);
				expect(updateSpy).not.toHaveBeenCalled();
				testService.patch({ reasonForCreation: 'Latest' });
				TestBed.flushEffects();
				vi.advanceTimersByTime(99);
				expect(updateSpy).not.toHaveBeenCalled();
				vi.advanceTimersByTime(1);
				expect(updateSpy).toHaveBeenCalledTimes(1);
				expect(updateSpy).toHaveBeenCalledWith(expect.objectContaining({ reasonForCreation: 'Latest' }));
			} finally {
				vi.useRealTimers();
			}
		});

		it.each([
			[Modes.EDIT, false],
			[Modes.AMEND, false],
			[Modes.SUMMARY, true],
			[Modes.ABANDON, true],
			[Modes.VIEW, true],
		])('does not mirror in %s mode with editing result present: %s', (mode, hasEditingResult) => {
			vi.useFakeTimers();
			try {
				testService.mode.set(mode);
				vi.spyOn(component as never, 'testResultInEdit').mockReturnValue(
					(hasEditingResult ? { testTypes: [{}] } : undefined) as never
				);
				const updateSpy = vi.spyOn(testRecordsService, 'updateEditingTestResult');
				fixture.detectChanges();
				testService.patch({ reasonForCreation: 'Not mirrored' });
				TestBed.flushEffects();
				vi.advanceTimersByTime(100);
				expect(updateSpy).not.toHaveBeenCalled();
			} finally {
				vi.useRealTimers();
			}
		});
	});

	describe('onReview', () => {
		const populateReviewFields = () => {
			testService.initialMode.set(Modes.EDIT);
			testService.mode.set(Modes.EDIT);
			testService.patch({
				contingencyTestNumber: '123456',
				countryOfRegistration: 'gb',
				euVehicleCategory: 'm1',
				odometerReading: 100,
				odometerReadingUnits: 'miles',
				reasonForCreation: 'Reason for creating the test',
				testStationPNumber: 'P12345',
				testerStaffId: '12345',
				testTypes: [
					{
						testTypeStartTimestamp: '2025-01-01T10:00:00.000Z',
						testTypeEndTimestamp: '2025-01-01T10:30:00.000Z',
					},
				],
			});
		};

		it('links the Part 9 global validation message to Documentation', () => {
			const result = createMockTestResult({
				testTypes: [createMockTestType({ testTypeId: '59', testResult: TestResults.FAIL })],
			});
			store.overrideSelector(toEditOrNotToEdit, result);
			store.refreshState();
			testService.patch(result);
			testService.testType.adrFail.reasons().value.set([ADR_FAILURE_PART_9]);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onReview();

			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					{
						error: 'Enter explanation for why it does not comply with the requirements',
						anchorLink: 'part9DocumentationNotes',
						accordion: 'test',
					},
				])
			);
		});

		it('flushes deselected Part 9 notes out of the review payload without clearing the draft', () => {
			const result = createMockTestResult({
				testTypes: [createMockTestType({ testTypeId: '59', testResult: TestResults.FAIL })],
			});
			store.overrideSelector(toEditOrNotToEdit, result);
			store.refreshState();
			testService.patch(result);
			const adr = testService.testType.adrFail;
			adr.reasons().value.set([ADR_FAILURE_ROADWORTHINESS, ADR_FAILURE_PART_9]);
			adr.part9DocumentationNotes().value.set('Draft details');
			adr.reasons().value.set([ADR_FAILURE_ROADWORTHINESS]);
			const update = vi.spyOn(testRecordsService, 'updateEditingTestResult');

			component.onReview();

			expect(update.mock.calls.at(-1)?.[0].testTypes[0].adrFail).toEqual({
				isRwtStandardFailure: true,
				isPart9Failure: false,
			});
			expect(adr.part9DocumentationNotes().value()).toBe('Draft details');
		});

		it('blocks review for an empty signal reason and allows it after correction', () => {
			populateReviewFields();
			component.form.reasonForCreation().value.set('');
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onReview();

			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({ error: 'Reason for creation is required', anchorLink: 'reasonForCreation' }),
				])
			);

			component.form.reasonForCreation().value.set('Reason for creating the test');
			component.onReview();
			expect(testService.mode()).toBe(Modes.SUMMARY);
		});

		it('keeps contingency number validation active when reviewing a new test', () => {
			populateReviewFields();
			component.form.contingencyTestNumber().value.set('12345');
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onReview();

			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					{
						error: 'Contingency Test Number must be greater than or equal to 6 characters',
						anchorLink: 'contingencyTestNumber',
					},
				])
			);

			component.form.contingencyTestNumber().value.set('01234567');
			component.onReview();

			expect(testService.mode()).toBe(Modes.SUMMARY);
			expect(testService.value().contingencyTestNumber).toBe('01234567');
		});

		it('should set mode to SUMMARY when form is valid', () => {
			testService.testType.testResult().value.set(TestResults.FAIL);
			const markAsTouchedSpy = vi.spyOn(component.form(), 'markAsTouched');
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			component.onReview();

			expect(markAsTouchedSpy).toHaveBeenCalled();
			expect(testService.mode()).toBe(Modes.SUMMARY);
		});

		it('should set global errors when form has validation errors', () => {
			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockReturnValue([
				{ error: 'Test error', anchorLink: 'testField' },
			]);
			const setErrorsSpy = vi.spyOn(globalErrorService, 'setErrors');

			component.onReview();

			expect(setErrorsSpy).toHaveBeenCalled();
		});

		it('should set warning when tech record is provisional and test result is PASS for a first test', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('41');

			component.onReview();

			expect(setWarningsSpy).toHaveBeenCalledWith([
				{
					warning:
						'This test will update the tech record to current, if the page is showing as provisional then refresh the page',
				},
			]);
		});

		it('should set warning when tech record is provisional and test result is PRS for a first test', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PRS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('95');

			component.onReview();

			expect(setWarningsSpy).toHaveBeenCalledWith([
				{
					warning:
						'This test will update the tech record to current, if the page is showing as provisional then refresh the page',
				},
			]);
		});

		it('should set warning for notifiable alteration test type', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('38');

			component.onReview();

			expect(setWarningsSpy).toHaveBeenCalled();
		});

		it('should set warning for COIF test type', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('142');

			component.onReview();

			expect(setWarningsSpy).toHaveBeenCalled();
		});

		it('should set warning for IVA test type', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('133');

			component.onReview();

			expect(setWarningsSpy).toHaveBeenCalled();
		});

		it('should not set warning when tech record is CURRENT', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.CURRENT } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('41');

			component.onReview();

			expect(setWarningsSpy).not.toHaveBeenCalled();
		});

		it('should not set warning when test result is FAIL', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.FAIL);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('41');

			component.onReview();

			expect(setWarningsSpy).not.toHaveBeenCalled();
		});

		it('should not set warning when test type does not qualify', () => {
			store.overrideSelector(techRecord, { techRecord_statusCode: StatusCodes.PROVISIONAL } as any);
			store.refreshState();

			testService.testType.testResult().value.set(TestResults.PASS);
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);

			const setWarningsSpy = vi.spyOn(globalWarningService, 'setWarnings');
			vi.spyOn(component as any, 'testTypeId').mockReturnValue('94');

			component.onReview();

			expect(setWarningsSpy).not.toHaveBeenCalled();
		});
	});

	describe('onReview error sorting', () => {
		it('should sort errors by DOM position regardless of form control declaration order', () => {
			const container = document.createElement('div');
			const elFirst = document.createElement('input');
			elFirst.id = 'contingencyTestNumber';
			const elSecond = document.createElement('input');
			elSecond.id = 'testStationPNumber';
			container.appendChild(elFirst);
			container.appendChild(elSecond);
			document.body.appendChild(container);

			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockReturnValue([
				{ error: 'Visit error', anchorLink: 'testStationPNumber' },
				{ error: 'Test error', anchorLink: 'contingencyTestNumber' },
			]);
			const setErrorsSpy = vi.spyOn(globalErrorService, 'setErrors');

			component.onReview();

			expect(setErrorsSpy).toHaveBeenCalledWith([
				{ error: 'Test error', anchorLink: 'contingencyTestNumber' },
				{ error: 'Visit error', anchorLink: 'testStationPNumber' },
			]);

			document.body.removeChild(container);
		});

		it('should list COIF custom defect errors after the other errors, like the dynamic form', () => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				testTypes: [{ testTypeId: '142' }],
			} as TestResultSchema);
			store.refreshState();
			const container = document.createElement('div');
			for (const id of ['referenceNumber-0', 'defectName-0', 'reasonForCreation']) {
				const el = document.createElement('input');
				el.id = id;
				container.appendChild(el);
			}
			document.body.appendChild(container);

			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockReturnValue([
				{ error: 'Defect Name is required', anchorLink: 'defectName-0' },
				{ error: 'Reference Number is required', anchorLink: 'referenceNumber-0' },
				{ error: 'Reason for creation is required', anchorLink: 'reasonForCreation' },
			]);
			const setErrorsSpy = vi.spyOn(globalErrorService, 'setErrors');

			component.onReview();

			expect(setErrorsSpy).toHaveBeenCalledWith([
				{ error: 'Reason for creation is required', anchorLink: 'reasonForCreation' },
				{ error: 'Reference Number is required', anchorLink: 'referenceNumber-0' },
				{ error: 'Defect Name is required', anchorLink: 'defectName-0' },
			]);

			document.body.removeChild(container);
		});

		it('should place errors with no matching DOM element at the end', () => {
			const container = document.createElement('div');
			const el = document.createElement('input');
			el.id = 'knownField';
			container.appendChild(el);
			document.body.appendChild(container);

			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockReturnValue([
				{ error: 'Unknown field error', anchorLink: 'unknownField' },
				{ error: 'Known field error', anchorLink: 'knownField' },
			]);
			const setErrorsSpy = vi.spyOn(globalErrorService, 'setErrors');

			component.onReview();

			expect(setErrorsSpy).toHaveBeenCalledWith([
				{ error: 'Known field error', anchorLink: 'knownField' },
				{ error: 'Unknown field error', anchorLink: 'unknownField' },
			]);

			document.body.removeChild(container);
		});
	});

	describe('onCancel', () => {
		it('should set mode back to EDIT', () => {
			testService.initialMode.set(Modes.EDIT);
			testService.mode.set(Modes.SUMMARY);
			component.onCancel(testService.initialMode());

			expect(testService.mode()).toBe(Modes.EDIT);
		});

		it('should clear warnings', () => {
			const clearWarningsSpy = vi.spyOn(globalWarningService, 'clearWarnings');
			testService.initialMode.set(Modes.EDIT);
			component.onCancel(testService.initialMode());

			expect(clearWarningsSpy).toHaveBeenCalled();
		});

		it('should stop abandoning the test when backing out of the abandon flow', () => {
			testService.initialMode.set(Modes.EDIT);
			testService.mode.set(Modes.ABANDON);
			testService.isAbandoning.set(true);

			component.onCancel(testService.initialMode());

			expect(testService.isAbandoning()).toBe(false);
		});

		it('should clear errors', () => {
			const clearErrorsSpy = vi.spyOn(TestBed.inject(GlobalErrorService), 'clearErrors');
			testService.initialMode.set(Modes.EDIT);
			testService.mode.set(Modes.ABANDON);

			component.onCancel(testService.initialMode());

			expect(clearErrorsSpy).toHaveBeenCalled();
		});
	});

	describe('onMarkAsAbandoned', () => {
		it('blocks missing vehicle details and proceeds when they are supplied', () => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'car',
				testTypes: [{ testTypeId: '1' }],
			} as TestResultSchema);
			store.refreshState();
			testService.patch({
				reasonForCreation: 'Contingency',
				testStationPNumber: '12345',
				testerStaffId: '12345',
				contingencyTestNumber: '123456',
				testTypes: [
					{
						testTypeId: '1',
						testTypeStartTimestamp: '2026-01-01T10:00:00.000Z',
						testTypeEndTimestamp: '2026-01-01T11:00:00.000Z',
					},
				],
			});
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onMarkAsAbandoned();

			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({
						error: 'Country Of Registration is required',
						anchorLink: 'countryOfRegistration',
					}),
					expect.objectContaining({ error: 'Odometer Reading is required', anchorLink: 'odometerReading' }),
					expect.objectContaining({ error: 'Odometer Reading Units is required', anchorLink: 'odometerReadingUnits' }),
				])
			);

			testService.patch({ countryOfRegistration: 'gb', odometerReading: 0, odometerReadingUnits: 'miles' });
			component.onMarkAsAbandoned();

			expect(testService.mode()).toBe(Modes.ABANDON);
		});

		it('keeps the group 3 secondary certificate visible and required before opening abandonment reasons', () => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				contingencyTestNumber: '123456',
				countryOfRegistration: 'gb',
				euVehicleCategory: 'm2',
				odometerReading: 100,
				odometerReadingUnits: 'miles',
				reasonForCreation: 'Reason for creation',
				testStationPNumber: 'P12345',
				testerStaffId: '12345',
				testTypes: [
					{
						testTypeId: '143',
						testTypeStartTimestamp: '2025-01-01T10:00:00.000Z',
						testTypeEndTimestamp: '2025-01-01T10:30:00.000Z',
						secondaryCertificateNumber: null,
						prohibitionIssued: true,
						customDefects: [],
					},
				],
			} as TestResultSchema);
			store.refreshState();
			fixture.detectChanges();
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			expect(testService.testType.testResult().value()).toBe(TestResults.PASS);
			expect(fixture.nativeElement.querySelector('#secondaryCertificateNumber')).toBeTruthy();
			component.onMarkAsAbandoned();

			expect(testService.mode()).toBe(Modes.EDIT);
			expect(testService.testType.secondaryCertificateNumber().hidden()).toBe(false);
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('#secondaryCertificateNumber')).toBeTruthy();
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({
						error: 'Secondary certificate number is required with Result',
						anchorLink: 'secondaryCertificateNumber',
					}),
				])
			);

			testService.testType.secondaryCertificateNumber().value.set('CERT123');
			component.onMarkAsAbandoned();

			expect(testService.mode()).toBe(Modes.ABANDON);
		});

		it('should flag the test as being abandoned before validating the form', () => {
			testService.initialMode.set(Modes.EDIT);
			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockImplementation(() => {
				// the sections read this flag while their validators run
				expect(testService.isAbandoning()).toBe(true);
				return [];
			});

			component.onMarkAsAbandoned();

			expect(testService.isAbandoning()).toBe(true);
			expect(testService.mode()).toBe(Modes.ABANDON);
		});

		it('should retain abandonment validation when the form is invalid', () => {
			testService.initialMode.set(Modes.EDIT);
			const globalErrorService = TestBed.inject(GlobalErrorService);
			vi.spyOn(globalErrorService, 'extractSignalFormErrors').mockReturnValue([
				{ error: 'Contingency Test Number is required', anchorLink: 'contingencyTestNumber' },
			]);

			component.onMarkAsAbandoned();

			expect(testService.isAbandoning()).toBe(true);
			expect(testService.mode()).toBe(Modes.EDIT);
		});

		it.each([
			['hgv', '86'],
			['psv', '142'],
		])(
			'keeps vehicle required errors absent after a blocked abandonment of a %s test %s and restores them on Review',
			(vehicleType, testTypeId) => {
				store.overrideSelector(toEditOrNotToEdit, {
					vehicleType,
					testTypes: [{ testTypeId }],
				} as TestResultSchema);
				store.refreshState();
				const fields = [
					testService.form.countryOfRegistration,
					testService.form.odometerReading,
					testService.form.odometerReadingUnits,
				];
				const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
				const vehicleErrors = [
					expect.objectContaining({
						anchorLink: 'countryOfRegistration',
						error: 'Country Of Registration is required',
					}),
					expect.objectContaining({ anchorLink: 'odometerReading', error: 'Odometer Reading is required' }),
					expect.objectContaining({
						anchorLink: 'odometerReadingUnits',
						error: 'Odometer Reading Units is required',
					}),
				];

				component.onMarkAsAbandoned();

				expect(testService.mode()).toBe(Modes.EDIT);
				expect(setErrors).toHaveBeenCalled();
				for (const field of fields) {
					expect(field().touched()).toBe(true);
					expect(field().errors()).toEqual([]);
				}
				expect(setErrors.mock.lastCall?.[0]).not.toEqual(expect.arrayContaining(vehicleErrors));

				component.onReview();

				expect(testService.mode()).toBe(Modes.EDIT);
				for (const field of fields) {
					expect(field().touched()).toBe(true);
					expect(field().errors()).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'required' })]));
				}
				expect(setErrors.mock.lastCall?.[0]).toEqual(expect.arrayContaining(vehicleErrors));
			}
		);
	});

	describe('onAbandon', () => {
		it('marks abandonment fields touched and reports a missing reason', () => {
			testService.mode.set(Modes.ABANDON);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onAbandon();

			expect(testService.testType.reasonForAbandoning().touched()).toBe(true);
			expect(testService.testType.additionalCommentsForAbandon().touched()).toBe(true);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({
						error: 'Why was this test abandoned? is required',
						anchorLink: 'reasonForAbandoning',
					}),
				])
			);
		});

		it('includes the selected reason and additional comments in the submitted test result', () => {
			testService.initialMode.set(Modes.EDIT);
			let storedTestResult = testService.value() as TestResultSchema;
			vi.spyOn(component as never, 'testResult').mockImplementation(() => storedTestResult);
			vi.spyOn(testRecordsService, 'updateEditingTestResult').mockImplementation((testResult) => {
				storedTestResult = testResult;
			});
			vi.spyOn(TestBed.inject(ResultOfTestService), 'toggleAbandoned').mockImplementation((result) => {
				storedTestResult = {
					...storedTestResult,
					testTypes: [{ ...storedTestResult.testTypes[0], testResult: result }],
				};
			});
			const createSpy = vi.spyOn(testRecordsService, 'createTestResult').mockImplementation();
			vi.spyOn(TestBed.inject(GlobalErrorService), 'extractSignalFormErrors').mockReturnValue([]);
			testService.patch({
				testTypes: [
					{
						testTypeId: '95',
						reasonForAbandoning: ['Abandoned at presenter request'] as never,
						additionalCommentsForAbandon: 'Presenter could not continue the test',
					},
				],
			});

			component.onAbandon();

			expect(createSpy).toHaveBeenCalledWith(
				expect.objectContaining({
					testTypes: [
						expect.objectContaining({
							testResult: TestResults.ABANDONED,
							reasonForAbandoning: 'Abandoned at presenter request',
							additionalCommentsForAbandon: 'Presenter could not continue the test',
						}),
					],
				})
			);
		});
	});

	describe('section visibility', () => {
		const setTestResult = (vehicleType: string, testTypeId: string) => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType,
				testTypes: [{ testTypeId, defects: [] }],
			} as TestResultSchema);
			store.refreshState();
		};

		it('should show seatbelts and defects for a PSV annual test', () => {
			setTestResult('psv', '1');

			expect(!testService.testType.seatbeltInstallationCheckDate().hidden()).toBe(true);
			expect(!testService.testType.defects().hidden()).toBe(true);
			expect(!testService.testType.requiredStandards().hidden()).toBe(false);
			expect(!testService.testType.customDefects().hidden()).toBe(false);
		});

		it.each(['psv', 'hgv', 'trl', 'car', 'lgv', 'motorcycle'])(
			'should show required standards and additional defects instead of seatbelts and defects for a %s IVA/MSVA test',
			(vehicleType) => {
				setTestResult(vehicleType, '130');

				expect(!testService.testType.seatbeltInstallationCheckDate().hidden()).toBe(false);
				expect(!testService.testType.defects().hidden()).toBe(false);
				expect(!testService.testType.requiredStandards().hidden()).toBe(true);
				expect(!testService.testType.customDefects().hidden()).toBe(true);
			}
		);

		it.each([Modes.EDIT, Modes.AMEND, Modes.VIEW, Modes.SUMMARY])(
			'renders custom defects instead of ordinary defects for group 4 in %s',
			(mode) => {
				setTestResult('psv', '147');
				testService.initialMode.set(mode === Modes.SUMMARY ? Modes.AMEND : mode);
				testService.mode.set(mode);
				vi.spyOn(component, 'ngOnInit').mockImplementation();
				fixture.detectChanges();

				expect(fixture.nativeElement.querySelector('app-test-custom-defects')).toBeTruthy();
				expect(fixture.nativeElement.querySelector('app-test-defects')).toBeNull();
				expect(fixture.nativeElement.querySelector('app-test-required-standards')).toBeNull();
				expect(fixture.nativeElement.textContent).toContain('Custom Defects');
			}
		);

		it('renders the legacy sections and seatbelt heading for specialist group 2 in view mode', () => {
			setTestResult('psv', '142');
			testService.initialMode.set(Modes.VIEW);
			testService.mode.set(Modes.VIEW);
			vi.spyOn(component, 'ngOnInit').mockImplementation();
			fixture.detectChanges();

			expect(fixture.nativeElement.querySelector('#accordion-control-seatbelts')?.textContent).toContain('Seatbelt');
			expect(fixture.nativeElement.querySelector('#accordion-control-seatbelts')?.textContent).not.toContain(
				'Seatbelts'
			);
			expect(fixture.nativeElement.querySelector('app-seatbelts')).toBeTruthy();
			expect(fixture.nativeElement.querySelector('app-test-custom-defects')).toBeTruthy();
			expect(fixture.nativeElement.querySelector('app-test-defects')).toBeNull();
			expect(fixture.nativeElement.querySelector('app-test-required-standards')).toBeNull();
		});

		it.each(['1', '15'])('uses the legacy seatbelt heading for PSV test %s only in view', (testTypeId) => {
			setTestResult('psv', testTypeId);
			vi.spyOn(component, 'ngOnInit').mockImplementation();
			testService.initialMode.set(Modes.VIEW);
			testService.mode.set(Modes.VIEW);
			fixture.detectChanges();

			expect(fixture.nativeElement.querySelector('#accordion-control-seatbelts')?.textContent).not.toContain(
				'Seatbelts'
			);
			expect(fixture.nativeElement.querySelector('#accordion-control-seatbelts')?.textContent).toContain('Seatbelt');

			testService.initialMode.set(Modes.AMEND);
			testService.mode.set(Modes.AMEND);
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('#accordion-control-seatbelts')?.textContent).toContain('Seatbelts');
		});
	});

	describe('specialist group 4 review and save', () => {
		const defect = { referenceNumber: 'REF1', defectName: 'Name', defectNotes: 'Notes' };
		const setup = (mode: Modes, result: TestResults, defects: (typeof defect)[]) => {
			testService.initialMode.set(mode);
			testService.mode.set(mode);
			testService.patch({
				vehicleType: 'psv',
				contingencyTestNumber: '123456',
				countryOfRegistration: 'gb',
				euVehicleCategory: 'm2',
				odometerReading: 100,
				odometerReadingUnits: 'miles',
				reasonForCreation: 'Reason for creation',
				testStationPNumber: 'P12345',
				testerStaffId: '12345',
				testTypes: [
					{
						testTypeId: '147',
						testResult: result,
						testTypeStartTimestamp: '2025-01-01T10:00:00.000Z',
						testTypeEndTimestamp: '2025-01-01T10:30:00.000Z',
						prohibitionIssued: true,
						seatbeltInstallationCheckDate: false,
						secondaryCertificateNumber: 'CERT1',
						reasonForAbandoning: 'Reason',
						additionalCommentsForAbandon: 'Notes',
						customDefects: defects,
					},
				],
			});
			const setStoredResult = (value: TestResultSchema) => {
				store.overrideSelector(toEditOrNotToEdit, value);
				store.refreshState();
			};
			setStoredResult(testService.value());
			vi.spyOn(testRecordsService, 'updateEditingTestResult').mockImplementation(setStoredResult);
		};

		it.each([
			[TestResults.PASS, false],
			[TestResults.PASS, true],
			[TestResults.FAIL, false],
			[TestResults.PRS, false],
		])('allows abandonment from %s with defects=%s and no certificate', (result, hasDefects) => {
			setup(Modes.EDIT, result, hasDefects ? [defect] : []);
			testService.testType.secondaryCertificateNumber().value.set(null);
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
		});

		it('makes the four vehicle fields optional only while abandoning and restores them on Review', () => {
			setup(Modes.EDIT, TestResults.PASS, []);
			const { euVehicleCategory, countryOfRegistration, odometerReading, odometerReadingUnits, testStationPNumber } =
				testService.form;
			euVehicleCategory().value.set(null);
			countryOfRegistration().value.set(null);
			odometerReading().value.set(null);
			odometerReadingUnits().value.set(null);
			testStationPNumber().value.set(null);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			const fields = [euVehicleCategory, countryOfRegistration, odometerReading, odometerReadingUnits];
			const anchors = ['euVehicleCategory', 'countryOfRegistration', 'odometerReading', 'odometerReadingUnits'];

			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors.mock.lastCall?.[0]).toEqual(
				expect.arrayContaining([expect.objectContaining({ error: 'Test Station Details is required' })])
			);
			for (const field of fields) {
				expect(
					field()
						.errors()
						.some((error) => error.kind === 'required')
				).toBe(false);
			}
			for (const anchor of anchors) {
				expect(setErrors.mock.lastCall?.[0]).not.toEqual(
					expect.arrayContaining([expect.objectContaining({ anchorLink: anchor })])
				);
			}

			component.onReview();
			expect(testService.mode()).toBe(Modes.EDIT);
			for (const anchor of anchors) {
				expect(setErrors.mock.lastCall?.[0]).toEqual(
					expect.arrayContaining([expect.objectContaining({ anchorLink: anchor })])
				);
			}

			testStationPNumber().value.set('P12345');
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
			component.onCancel(Modes.EDIT);
			for (const field of fields) {
				expect(
					field()
						.errors()
						.some((error) => error.kind === 'required')
				).toBe(true);
			}
		});

		it('still validates supplied vehicle values when abandoning', () => {
			setup(Modes.EDIT, TestResults.PASS, []);
			testService.form.countryOfRegistration().value.set('[INVALID_OPTION]');
			testService.form.odometerReading().value.set(10000000);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');

			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors.mock.lastCall?.[0]).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ error: 'Country Of Registration is invalid', anchorLink: 'countryOfRegistration' }),
					expect.objectContaining({
						error: 'Odometer Reading must be less than or equal to 9999999',
						anchorLink: 'odometerReading',
					}),
				])
			);
		});

		it('does not require either odometer field when only its counterpart is supplied during abandonment', () => {
			setup(Modes.EDIT, TestResults.PASS, []);
			const { odometerReading, odometerReadingUnits } = testService.form;
			testService.isAbandoning.set(true);
			odometerReading().value.set(100);
			odometerReadingUnits().value.set(null);
			expect(odometerReadingUnits().errors()).toEqual([]);
			odometerReading().value.set(null);
			odometerReadingUnits().value.set('miles');
			expect(odometerReading().errors()).toEqual([]);
		});

		it('restores pass certificate and defect consistency validation after cancelling abandonment', () => {
			setup(Modes.EDIT, TestResults.PASS, [defect]);
			testService.testType.secondaryCertificateNumber().value.set(null);
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.ABANDON);
			component.onCancel(Modes.EDIT);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onReview();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({ error: 'Secondary certificate number is required with Result' }),
					expect.objectContaining({ error: 'Cannot pass test when defects are present' }),
				])
			);
		});

		it('keeps unrelated required validation active while starting abandonment', () => {
			setup(Modes.EDIT, TestResults.FAIL, []);
			testService.form.testStationPNumber().value.set(null);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onMarkAsAbandoned();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([expect.objectContaining({ error: 'Test Station Details is required' })])
			);
			component.onReview();
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([expect.objectContaining({ error: 'Cannot fail test when no defects are present' })])
			);
		});

		it('saves corrected amendment timestamps at both levels', () => {
			setup(Modes.AMEND, TestResults.PASS, []);
			const start = '2025-01-02T10:00:00.000Z';
			const end = '2025-01-02T11:00:00.000Z';
			testService.testType.testTypeStartTimestamp().value.set(start);
			testService.testType.testTypeEndTimestamp().value.set(end);
			component.onReview();
			expect(testService.mode()).toBe(Modes.SUMMARY);
			const save = vi.spyOn(testRecordsService, 'updateTestResult').mockImplementation();
			component.onSubmit();
			expect(save).toHaveBeenCalledWith(
				expect.objectContaining({
					testStartTimestamp: start,
					testEndTimestamp: end,
					testTypes: [expect.objectContaining({ testTypeStartTimestamp: start, testTypeEndTimestamp: end })],
				})
			);
		});

		it.each([
			[TestResults.PASS, TestResults.ABANDONED],
			[TestResults.PASS, TestResults.FAIL],
			[TestResults.FAIL, TestResults.PASS],
			[TestResults.FAIL, TestResults.ABANDONED],
		])('reviews an amendment from %s to %s without expiry or anniversary dates', (original, amended) => {
			setup(Modes.AMEND, original, original === TestResults.FAIL ? [defect] : []);
			testService.testType.testResult().value.set(amended);
			testService.testType.customDefects().value.set(amended === TestResults.FAIL ? [defect] : []);

			component.onReview();

			expect(testService.mode()).toBe(Modes.SUMMARY);
			expect(testService.value().testTypes[0].testExpiryDate).toBeFalsy();
			expect(testService.value().testTypes[0].testAnniversaryDate).toBeFalsy();
		});

		it.each([TestResults.PASS, TestResults.FAIL, TestResults.PRS])(
			'reviews and saves a new %s result with consistent custom defects',
			(result) => {
				setup(Modes.EDIT, result, result === TestResults.PASS ? [] : [defect]);
				component.onReview();
				expect(testService.mode()).toBe(Modes.SUMMARY);
				const save = vi.spyOn(testRecordsService, 'createTestResult').mockImplementation();
				component.onSubmit();
				expect(save).toHaveBeenCalledWith(
					expect.objectContaining({
						testTypes: [
							expect.objectContaining({
								testResult: result,
								customDefects:
									result === TestResults.PASS
										? []
										: [{ referenceNumber: 'REF1', defectName: 'Name', defectNotes: 'Notes' }],
							}),
						],
					})
				);
			}
		);

		it('blocks review for a missing custom defect reference until it is supplied', () => {
			setup(Modes.EDIT, TestResults.FAIL, [defect]);
			testService.testType.customDefects[0].referenceNumber().value.set(null);
			const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
			component.onReview();
			expect(testService.mode()).toBe(Modes.EDIT);
			expect(setErrors).toHaveBeenCalledWith(
				expect.arrayContaining([
					expect.objectContaining({ error: 'Reference Number is required', anchorLink: 'referenceNumber-0' }),
				])
			);
			testService.testType.customDefects[0].referenceNumber().value.set('REF1');
			component.onReview();
			expect(testService.mode()).toBe(Modes.SUMMARY);
		});

		it.each([Modes.EDIT, Modes.AMEND])(
			'blocks review for missing prohibition and saves custom defects in %s',
			(mode) => {
				setup(mode, TestResults.FAIL, [defect]);
				testService.testType.prohibitionIssued().value.set(null);
				const setErrors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
				component.onReview();
				expect(testService.mode()).toBe(mode);
				expect(setErrors).toHaveBeenCalledWith(
					expect.arrayContaining([expect.objectContaining({ error: 'Prohibition issued is required' })])
				);
				testService.testType.prohibitionIssued().value.set(false);
				component.onReview();
				expect(testService.mode()).toBe(Modes.SUMMARY);

				const save =
					mode === Modes.EDIT
						? vi.spyOn(testRecordsService, 'createTestResult').mockImplementation()
						: vi.spyOn(testRecordsService, 'updateTestResult').mockImplementation();
				component.onSubmit();
				expect(save).toHaveBeenCalledWith(
					expect.objectContaining({
						testTypes: [
							expect.objectContaining({
								customDefects: [{ referenceNumber: 'REF1', defectName: 'Name', defectNotes: 'Notes' }],
								prohibitionIssued: false,
							}),
						],
					})
				);
				const [saved] = save.mock.calls[0];
				testService.resetForm();
				testService.patch(saved);
				expect(testService.value().testTypes[0].customDefects).toEqual([
					{ referenceNumber: 'REF1', defectName: 'Name', defectNotes: 'Notes' },
				]);
			}
		);
	});

	describe('Emissions accordion', () => {
		it.each([
			{ vehicleType: 'psv', testTypeId: '39', visible: true },
			{ vehicleType: 'psv', testTypeId: '201', visible: true },
			{ vehicleType: 'hgv', testTypeId: '45', visible: true },
			{ vehicleType: 'hgv', testTypeId: '44', visible: true },
			{ vehicleType: 'psv', testTypeId: '1', visible: false },
		])('renders emissions=$visible for test type $testTypeId', ({ vehicleType, testTypeId, visible }) => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType,
				testTypes: [{ testTypeId, defects: [] }],
			} as TestResultSchema);
			store.refreshState();
			fixture.detectChanges();

			expect(!!fixture.nativeElement.querySelector('app-emissions')).toBe(visible);
		});
	});
});
