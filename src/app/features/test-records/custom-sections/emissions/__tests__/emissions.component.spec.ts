import { Modes } from '@/src/app/models/modes.enum';
import { TestService } from '@/src/app/services/test/test.service';
import { initialAppState } from '@/src/app/store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { EmissionsComponent } from '../emissions.component';

describe('EmissionsComponent', () => {
	let fixture: ComponentFixture<EmissionsComponent>;
	let component: EmissionsComponent;
	let testService: TestService;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [EmissionsComponent],
			providers: [provideMockStore({ initialState: initialAppState })],
		}).compileComponents();

		testService = TestBed.inject(TestService);
		testService.resetForm();
		testService.mode.set(Modes.EDIT);

		fixture = TestBed.createComponent(EmissionsComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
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
