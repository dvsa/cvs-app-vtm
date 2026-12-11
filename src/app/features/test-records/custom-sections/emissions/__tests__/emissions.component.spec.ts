import { Modes } from '@/src/app/models/modes.enum';
import { TestService } from '@/src/app/services/test/test.service';
import { initialAppState } from '@/src/app/store';
import { toEditOrNotToEdit } from '@/src/app/store/test-records';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestResults } from '@dvsa/cvs-type-definitions/types/v1/enums/testResult.enum.js';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { EmissionsComponent } from '../emissions.component';

describe('EmissionsComponent', () => {
	let fixture: ComponentFixture<EmissionsComponent>;
	let component: EmissionsComponent;
	let testService: TestService;
	let store: MockStore;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [EmissionsComponent],
			providers: [provideMockStore({ initialState: initialAppState })],
		}).compileComponents();

		testService = TestBed.inject(TestService);
		store = TestBed.inject(MockStore);
		testService.resetForm();
		testService.mode.set(Modes.EDIT);

		fixture = TestBed.createComponent(EmissionsComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	afterEach(() => {
		store.resetSelectors();
	});

	it('should create', () => {
		expect(component).toBeTruthy();
	});

	it('renders a field for every emissions question', () => {
		const text = fixture.nativeElement.textContent;
		expect(text).toContain('Emissions standard');
		expect(text).toContain('Smoke test K limit applied');
		expect(text).toContain('Fuel type');
		expect(text).toContain('Modification code');
		expect(text).toContain('Modification description');
	});

	it('derives the modification code and description options from the related enums', () => {
		expect(component.modTypeCode.map((option) => option.value)).toEqual(['p', 'm', 'g']);
		expect(component.modTypeDescription.map((option) => option.value)).toEqual([
			'particulate trap',
			'modification or change of engine',
			'gas engine',
		]);
	});

	describe('modTypeCodeField', () => {
		it('exposes the nested modType.code field', () => {
			expect(component.modTypeCodeField().value()).toBe('');

			component.modTypeCodeField().value.set('m');

			expect(component.modTypeCodeField().value()).toBe('m');
			expect(testService.testType.modType().value()).toEqual({ code: 'm', description: '' });
		});
	});

	describe('modTypeDescriptionField', () => {
		it('exposes the nested modType.description field', () => {
			expect(component.modTypeDescriptionField().value()).toBe('');

			component.modTypeDescriptionField().value.set('gas engine');

			expect(component.modTypeDescriptionField().value()).toBe('gas engine');
			expect(testService.testType.modType().value()).toEqual({ code: '', description: 'gas engine' });
		});
	});

	it('keeps modType.code and modType.description as parts of a single object', () => {
		component.modTypeCodeField().value.set('g');
		component.modTypeDescriptionField().value.set('gas engine');

		expect(testService.testType.modType().value()).toEqual({ code: 'g', description: 'gas engine' });
		// Setting one field must not clobber the other.
		expect(component.modTypeCodeField().value()).toBe('g');
		expect(component.modTypeDescriptionField().value()).toBe('gas engine');
	});

	it('reflects the selected modification code in the rendered radio input', () => {
		component.modTypeCodeField().value.set('m');
		fixture.detectChanges();

		const selected: HTMLInputElement = fixture.nativeElement.querySelector('#code-m-radio');
		const unselected: HTMLInputElement = fixture.nativeElement.querySelector('#code-p-radio');
		expect(selected.checked).toBe(true);
		expect(unselected.checked).toBe(false);
	});

	describe('modification details', () => {
		beforeEach(() => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				testTypes: [{ testTypeId: '39', testResult: TestResults.PASS }],
			} as TestResultSchema);
			store.refreshState();
			testService.testType.testResult().value.set(TestResults.PASS);
		});

		describe('required emissions fields', () => {
			it.each(['39', '201', '44', '45'])('updates requirements as the result changes for %s', (testTypeId) => {
				store.overrideSelector(toEditOrNotToEdit, {
					testTypes: [{ testTypeId, testResult: TestResults.PASS }],
				} as TestResultSchema);
				store.refreshState();
				const fields = [
					testService.testType.emissionStandard,
					testService.testType.smokeTestKLimitApplied,
					testService.testType.fuelType,
					component.modTypeCodeField,
				];
				for (const [result, expected] of [
					[null, true],
					[TestResults.PASS, true],
					[TestResults.FAIL, false],
					[TestResults.ABANDONED, false],
					[TestResults.PASS, true],
				] as const) {
					testService.testType.testResult().value.set(result);
					expect(component.modTypeDescriptionField().required()).toBe(false);
					for (const field of fields) {
						expect(field().required()).toBe(expected);
						expect(
							field()
								.errors()
								.some((error) => error.kind === 'required')
						).toBe(expected);
					}
				}
				testService.isAbandoning.set(true);
				for (const field of fields) expect(field().required()).toBe(false);
				testService.isAbandoning.set(false);
			});

			it('does not require emissions fields for other test groups', () => {
				store.overrideSelector(toEditOrNotToEdit, { testTypes: [{ testTypeId: '1' }] } as TestResultSchema);
				store.refreshState();
				expect(testService.testType.emissionStandard().required()).toBe(false);
				expect(testService.testType.smokeTestKLimitApplied().required()).toBe(false);
				expect(testService.testType.fuelType().required()).toBe(false);
				expect(component.modTypeCodeField().required()).toBe(false);
			});
		});

		it.each([Modes.EDIT, Modes.AMEND])('switches visible and required fields in %s mode', (mode) => {
			testService.mode.set(mode);
			const typeUsed = testService.testType.modificationTypeUsed;
			const fitted = testService.testType.particulateTrapFitted;
			const serial = testService.testType.particulateTrapSerialNumber;

			for (const [code, showTrap, showModification] of [
				['', false, false],
				['p', true, false],
				['m', false, true],
				['g', false, true],
				['p', true, false],
			] as const) {
				component.modTypeCodeField().value.set(code);
				fixture.detectChanges();
				expect(!!fixture.nativeElement.querySelector('#particulateTrapFitted')).toBe(showTrap);
				expect(!!fixture.nativeElement.querySelector('#particulateTrapSerialNumber')).toBe(showTrap);
				expect(!!fixture.nativeElement.querySelector('#modificationTypeUsed')).toBe(showModification);
				expect(
					fitted()
						.errors()
						.some((error) => error.kind === 'required')
				).toBe(showTrap);
				expect(
					serial()
						.errors()
						.some((error) => error.kind === 'required')
				).toBe(showTrap);
				expect(
					typeUsed()
						.errors()
						.some((error) => error.kind === 'required')
				).toBe(showModification);
			}
		});

		it.each([TestResults.FAIL, TestResults.ABANDONED])('makes visible details optional for %s', (result) => {
			testService.testType.testResult().value.set(result);
			for (const code of ['p', 'm', 'g']) {
				component.modTypeCodeField().value.set(code);
				const fields =
					code === 'p'
						? [testService.testType.particulateTrapFitted, testService.testType.particulateTrapSerialNumber]
						: [testService.testType.modificationTypeUsed];
				for (const field of fields) {
					expect(field().hidden()).toBe(false);
					expect(field().required()).toBe(false);
					expect(field().errors()).toEqual([]);
				}
			}
		});

		it('makes visible details optional while abandoning', () => {
			component.modTypeCodeField().value.set('p');
			testService.isAbandoning.set(true);
			expect(testService.testType.particulateTrapFitted().required()).toBe(false);
			expect(testService.testType.particulateTrapSerialNumber().required()).toBe(false);
			testService.isAbandoning.set(false);
			expect(testService.testType.particulateTrapFitted().required()).toBe(true);
		});

		it.each([
			['p', 'particulateTrapFitted'],
			['p', 'particulateTrapSerialNumber'],
			['m', 'modificationTypeUsed'],
			['g', 'modificationTypeUsed'],
		] as const)('limits %s details to 100 characters', (code, name) => {
			component.modTypeCodeField().value.set(code);
			const field = testService.testType[name];
			field().value.set('a'.repeat(100));
			expect(field().valid()).toBe(true);
			field().value.set('a'.repeat(101));
			expect(field().errors()).toContainEqual(expect.objectContaining({ kind: 'maxLength' }));
		});

		it('retains entered trap details when switching codes and serializes them', () => {
			component.modTypeCodeField().value.set('p');
			testService.testType.particulateTrapFitted().value.set('Filter');
			testService.testType.particulateTrapSerialNumber().value.set('Serial 123');
			component.modTypeCodeField().value.set('m');
			component.modTypeCodeField().value.set('p');
			expect(testService.value().testTypes[0]).toMatchObject({
				particulateTrapFitted: 'Filter',
				particulateTrapSerialNumber: 'Serial 123',
			});
		});

		it.each([
			['m', 'p', 'modificationTypeUsed'],
			['p', 'm', 'particulateTrapFitted'],
			['p', 'g', 'particulateTrapSerialNumber'],
		] as const)('retains invalid %s details without validating the hidden field', (initialCode, nextCode, name) => {
			component.modTypeCodeField().value.set(initialCode);
			const field = testService.testType[name];
			const value = 'a'.repeat(101);
			field().value.set(value);
			expect(field().errors()).toContainEqual(expect.objectContaining({ kind: 'maxLength' }));

			component.modTypeCodeField().value.set(nextCode);
			expect(field().hidden()).toBe(true);
			expect(field().errors()).toEqual([]);
			expect(field().value()).toBe(value);

			component.modTypeCodeField().value.set(initialCode);
			expect(field().errors()).toContainEqual(expect.objectContaining({ kind: 'maxLength' }));
		});

		it('allows users to amend existing trap details', async () => {
			testService.mode.set(Modes.AMEND);
			testService.patch({
				testTypes: [
					{ modType: { code: 'p' }, particulateTrapFitted: 'old filter', particulateTrapSerialNumber: 'old' },
				],
			});
			fixture.detectChanges();
			await fixture.whenStable();
			fixture.detectChanges();
			const input: HTMLInputElement = fixture.nativeElement.querySelector('#particulateTrapSerialNumber');
			expect(input.value).toBe('old');
			input.value = 'new serial';
			input.dispatchEvent(new Event('input'));
			fixture.detectChanges();
			expect(testService.value().testTypes[0].particulateTrapSerialNumber).toBe('new serial');
			expect(testService.value().testTypes[0].particulateTrapFitted).toBe('old filter');
		});

		it('reveals trap inputs when the P radio is selected', () => {
			const radio: HTMLInputElement = fixture.nativeElement.querySelector('#code-p-radio');
			radio.click();
			fixture.detectChanges();
			expect(fixture.nativeElement.querySelector('#particulateTrapFitted')).toBeTruthy();
			expect(fixture.nativeElement.querySelector('#particulateTrapSerialNumber')).toBeTruthy();
		});
	});

	describe('smoke test K limit validation', () => {
		beforeEach(() => {
			store.overrideSelector(toEditOrNotToEdit, {
				vehicleType: 'psv',
				testTypes: [{ testTypeId: '39', testResult: TestResults.PASS }],
			} as TestResultSchema);
			store.refreshState();
			testService.testType.testResult().value.set(TestResults.PASS);
		});

		it.each([0, 0.001, 1.234, 9.999, '1.', '.5'])('accepts %s', (value) => {
			const field = testService.testType.smokeTestKLimitApplied;
			field().value.set(value);
			expect(field().errors()).toEqual([]);
		});

		it('still requires a value for a passing test', () => {
			const field = testService.testType.smokeTestKLimitApplied;
			field().value.set(null);
			expect(field().errors()).toContainEqual(expect.objectContaining({ kind: 'required' }));
		});

		it.each([
			[10, 'pattern'],
			[9.9991, 'pattern'],
			[1.2345, 'pattern'],
			[-1, 'pattern'],
			['abc', 'pattern'],
		])('rejects %s with a %s error', (value, kind) => {
			const field = testService.testType.smokeTestKLimitApplied;
			field().value.set(value);
			expect(field().errors()).toContainEqual(
				expect.objectContaining({
					kind,
					message: 'Smoke test K limit applied must be less than or equal to 9.999',
				})
			);
		});

		it.each([TestResults.FAIL, TestResults.ABANDONED])(
			'allows an empty value for %s but rejects invalid input',
			(result) => {
				const field = testService.testType.smokeTestKLimitApplied;
				testService.testType.testResult().value.set(result);
				field().value.set(null);
				expect(field().errors()).toEqual([]);
				field().value.set('10');
				expect(field().valid()).toBe(false);
			}
		);

		it('validates entered decimals and converts them to strings in the payload', () => {
			fixture.detectChanges();
			const input: HTMLInputElement = fixture.nativeElement.querySelector('#smokeTestKLimitApplied');
			input.value = '1.2345';
			input.dispatchEvent(new Event('input'));
			input.dispatchEvent(new Event('blur'));
			fixture.detectChanges();

			expect(testService.testType.smokeTestKLimitApplied().value()).toBe(1.2345);
			expect(testService.form().valid()).toBe(false);
			expect(fixture.nativeElement.textContent).toContain(
				'Smoke test K limit applied must be less than or equal to 9.999'
			);
			input.value = '1.234';
			input.dispatchEvent(new Event('input'));
			fixture.detectChanges();
			expect(testService.testType.smokeTestKLimitApplied().valid()).toBe(true);
			expect(testService.value().testTypes[0].smokeTestKLimitApplied).toBe('1.234');
		});

		it('converts zero to a string in the payload', () => {
			testService.testType.smokeTestKLimitApplied().value.set(0);
			expect(testService.value().testTypes[0].smokeTestKLimitApplied).toBe('0');
		});
	});

	it.each([Modes.VIEW, Modes.SUMMARY])('renders all emissions fields read-only in %s mode', (mode) => {
		store.overrideSelector(toEditOrNotToEdit, {
			testTypes: [
				{
					emissionStandard: 'euro 3',
					smokeTestKLimitApplied: '0',
					fuelType: 'diesel',
					modType: { code: 'm', description: 'modification or change of engine' },
					modificationTypeUsed: 'replacement engine',
				},
			],
		} as TestResultSchema);
		store.refreshState();
		testService.mode.set(mode);
		fixture.detectChanges();

		const expected: Record<string, string> = {
			'emissions-emissionStandard': 'Euro 3',
			'emissions-smokeTestKLimitApplied': '0',
			'emissions-fuelType': 'Diesel',
			'emissions-modTypeCode': 'M',
			'emissions-modTypeDescription': 'Modification or change of engine',
			'emissions-modificationTypeUsed': 'Replacement engine',
		};
		for (const [id, value] of Object.entries(expected)) {
			expect(fixture.nativeElement.querySelector(`#${id}`)?.textContent.trim()).toBe(value);
		}
		expect(fixture.nativeElement.querySelectorAll('input')).toHaveLength(0);
	});

	it('shows placeholders for missing values in the read-only view', () => {
		store.overrideSelector(toEditOrNotToEdit, { testTypes: [{}] } as TestResultSchema);
		store.refreshState();
		testService.mode.set(Modes.VIEW);
		fixture.detectChanges();

		const cells: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.govuk-table__cell');
		expect(cells).toHaveLength(5);
		for (const cell of cells) expect(cell.textContent?.trim()).toBe('-');
	});

	it('shows a legacy string modification type in the read-only view', () => {
		store.overrideSelector(toEditOrNotToEdit, { testTypes: [{ modType: 'p' }] } as TestResultSchema);
		store.refreshState();
		testService.mode.set(Modes.VIEW);
		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('#emissions-modTypeCode').textContent.trim()).toBe('P');
		expect(fixture.nativeElement.querySelector('#emissions-modTypeDescription').textContent.trim()).toBe('-');
	});

	it.each([Modes.VIEW, Modes.SUMMARY])('shows trap details read-only in %s mode', (mode) => {
		store.overrideSelector(toEditOrNotToEdit, {
			testTypes: [
				{
					modType: { code: 'p', description: 'particulate trap' },
					particulateTrapFitted: 'filter',
					particulateTrapSerialNumber: 'serial 123',
				},
			],
		} as TestResultSchema);
		store.refreshState();
		testService.mode.set(mode);
		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('#emissions-particulateTrapFitted').textContent.trim()).toBe('Filter');
		expect(fixture.nativeElement.querySelector('#emissions-particulateTrapSerialNumber').textContent.trim()).toBe(
			'Serial 123'
		);
		expect(fixture.nativeElement.querySelector('#emissions-modificationTypeUsed')).toBeNull();
	});

	describe('the test result value', () => {
		it.each([
			['p', TestResults.FAIL],
			['m', TestResults.ABANDONED],
			['g', TestResults.FAIL],
		])('preserves legacy code %s when amending an unrelated field', (code, result) => {
			testService.mode.set(Modes.AMEND);
			testService.patch({
				testTypes: [{ testTypeId: '39', testResult: result, modType: code }],
			});
			expect(component.modTypeCodeField().value()).toBe(code);
			testService.testType.additionalNotesRecorded().value.set('Updated notes');
			expect(testService.value().testTypes[0]).toMatchObject({
				testResult: result,
				additionalNotesRecorded: 'Updated notes',
				modType: { code, description: '' },
			});
		});

		it('replaces a previous description when hydrating a legacy string', () => {
			testService.patch({ testTypes: [{ modType: { code: 'm', description: 'old description' } }] });
			testService.patch({ testTypes: [{ modType: 'p' }] });
			expect(testService.value().testTypes[0].modType).toEqual({ code: 'p', description: '' });
		});

		it('omits modType when no modification code has been selected', () => {
			expect(testService.value().testTypes[0].modType).toBeUndefined();
		});

		it('includes modType once a modification code has been selected', () => {
			component.modTypeCodeField().value.set('p');
			component.modTypeDescriptionField().value.set('particulate trap');

			expect(testService.value().testTypes[0].modType).toEqual({
				code: 'p',
				description: 'particulate trap',
			});
		});
	});
});
