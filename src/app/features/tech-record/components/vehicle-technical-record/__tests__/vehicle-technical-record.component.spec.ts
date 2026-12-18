import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { GlobalErrorService } from '@core/components/global-error/global-error.service';
import { provideMockStore } from '@ngrx/store/testing';
import { initialAppState } from '@store/index';
import { TechRecordComponent } from '../../tech-record/tech-record.component';
import { VehicleTechnicalRecordComponent } from '../vehicle-technical-record.component';

describe('VehicleTechnicalRecordComponent', () => {
	let fixture: ComponentFixture<VehicleTechnicalRecordComponent>;
	let component: VehicleTechnicalRecordComponent;
	let router: Router;
	let route: ActivatedRoute;
	let errorService: GlobalErrorService;

	const setup = (data: Record<string, unknown> = {}) => {
		TestBed.configureTestingModule({
			imports: [VehicleTechnicalRecordComponent],
			providers: [
				provideRouter([]),
				provideMockStore({ initialState: initialAppState }),
				{ provide: ActivatedRoute, useValue: { snapshot: { data } } },
			],
		}).overrideComponent(VehicleTechnicalRecordComponent, { set: { template: '' } });

		router = TestBed.inject(Router);
		vi.spyOn(router, 'navigate').mockResolvedValue(true);
		route = TestBed.inject(ActivatedRoute);
		errorService = TestBed.inject(GlobalErrorService);

		fixture = TestBed.createComponent(VehicleTechnicalRecordComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	const withTechRecordComponent = (form: FormGroup) => {
		const techRecordComponent = { form, syncFormToStore: vi.fn() } as unknown as TechRecordComponent;
		Object.defineProperty(component, 'techRecordComponent', { value: () => techRecordComponent });
		return techRecordComponent;
	};

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('should create', () => {
		setup();
		expect(component).toBeTruthy();
	});

	it('should read the editing state from the route data', () => {
		setup({ isEditing: true });
		expect(component.isEditing).toBe(true);
	});

	it('should default to not editing', () => {
		setup();
		expect(component.isEditing).toBe(false);
	});

	describe('handleSubmit', () => {
		it('should do nothing when the tech record component is not rendered', () => {
			setup({ isEditing: true });
			const markAllAsTouched = vi.spyOn(errorService, 'markAllAsTouched');

			component.handleSubmit();

			expect(markAllAsTouched).not.toHaveBeenCalled();
			expect(router.navigate).not.toHaveBeenCalled();
		});

		it('should sync the form and navigate to the change summary when the form is valid', () => {
			setup({ isEditing: true });
			const techRecordComponent = withTechRecordComponent(new FormGroup({ vin: new FormControl('ABC') }));
			const setErrors = vi.spyOn(errorService, 'setErrors');

			component.handleSubmit();

			expect(techRecordComponent.syncFormToStore).toHaveBeenCalled();
			expect(router.navigate).toHaveBeenCalledWith(['change-summary'], { relativeTo: route });
			expect(setErrors).not.toHaveBeenCalled();
		});

		it('should set the global errors and not navigate when the form is invalid', () => {
			setup({ isEditing: true });
			const techRecordComponent = withTechRecordComponent(
				new FormGroup({ vin: new FormControl(null, () => ({ required: 'VIN is required' })) })
			);
			const setErrors = vi.spyOn(errorService, 'setErrors');

			component.handleSubmit();

			expect(setErrors).toHaveBeenCalled();
			expect(techRecordComponent.syncFormToStore).not.toHaveBeenCalled();
			expect(router.navigate).not.toHaveBeenCalled();
		});
	});

	it('should navigate back to the parent route', () => {
		setup();
		component.navigateBack();
		expect(router.navigate).toHaveBeenCalledWith(['../'], { relativeTo: route });
	});
});
