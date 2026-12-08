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
		expect(text).toContain('Modification type used');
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
		expect(cells).toHaveLength(6);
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

	describe('the test result value', () => {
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
