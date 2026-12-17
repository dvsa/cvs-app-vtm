import { RootRoutes } from '@/src/app/models/routes.enum';
import { VehicleTypes } from '@/src/app/models/vehicle-tech-record.model';
import { TechnicalRecordService } from '@/src/app/services/technical-record/technical-record.service';
import {
	clearADRDetailsBeforeUpdate,
	createVehicleRecord,
	selectTechRecord,
	updateADRAdditionalExaminerNotes,
} from '@/src/app/store/technical-records';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { Router, provideRouter } from '@angular/router';
import { GlobalErrorService } from '@core/components/global-error/global-error.service';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { AxlesService } from '@services/axles/axles.service';
import { RouterService } from '@services/router/router.service';
import { initialAppState } from '@store/index';
import { BehaviorSubject, of } from 'rxjs';
import { HydrateNewVehicleRecordComponent } from '../hydrate-new-vehicle-record.component';

describe('HydrateNewVehicleRecordComponent', () => {
	let fixture: ComponentFixture<HydrateNewVehicleRecordComponent>;
	let component: HydrateNewVehicleRecordComponent;
	let store: MockStore;
	let router: Router;
	let errorService: GlobalErrorService;
	let techRecord$: BehaviorSubject<TechRecordType<'put'> | undefined>;

	const technicalRecordService = {
		get techRecord$() {
			return techRecord$;
		},
		updateEditingTechRecord: vi.fn(),
		fixTechRecord: vi.fn((record) => record),
		getApprovalTypeAccordionDescription: vi.fn(() => ''),
		getWeightsAccordionDescription: vi.fn(() => ''),
		getTyresAccordionDescription: vi.fn(() => ''),
		getConfigAccordionDescription: vi.fn(() => ''),
		getBrakesAccordionDescription: vi.fn(() => ''),
	};

	const axlesService = {
		generateAxlesForm: vi.fn(() => new FormControl([])),
		generateAxleSpacingsForm: vi.fn(() => new FormControl([])),
	};

	const setup = (record?: Partial<TechRecordType<'put'>>, isEditing = true) => {
		techRecord$ = new BehaviorSubject(record as TechRecordType<'put'> | undefined);

		TestBed.configureTestingModule({
			imports: [HydrateNewVehicleRecordComponent],
			providers: [
				provideRouter([]),
				provideMockStore({ initialState: initialAppState }),
				{ provide: TechnicalRecordService, useValue: technicalRecordService },
				{ provide: RouterService, useValue: { getRouteDataProperty$: () => of(isEditing) } },
			],
		})
			.overrideComponent(HydrateNewVehicleRecordComponent, {
				set: { template: '', providers: [{ provide: AxlesService, useValue: axlesService }] },
			})
			.overrideProvider(AxlesService, { useValue: axlesService });

		store = TestBed.inject(MockStore);
		store.overrideSelector(selectTechRecord, record as never);
		router = TestBed.inject(Router);
		vi.spyOn(router, 'navigate').mockResolvedValue(true);
		errorService = TestBed.inject(GlobalErrorService);

		fixture = TestBed.createComponent(HydrateNewVehicleRecordComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('should create', () => {
		setup({ techRecord_vehicleType: VehicleTypes.CAR } as never);
		expect(component).toBeTruthy();
	});

	it('should navigate back to create a technical record when there is no record being created', () => {
		setup(undefined);
		expect(router.navigate).toHaveBeenCalledWith([RootRoutes.CREATE_TECHNICAL_RECORD]);
	});

	describe('axles', () => {
		it.each([VehicleTypes.HGV, VehicleTypes.TRL])('should add axle and axle spacing controls for a %s', (type) => {
			setup({ techRecord_vehicleType: type } as never);

			expect(component.form.contains('techRecord_axles')).toBe(true);
			expect(component.form.contains('techRecord_dimensions_axleSpacing')).toBe(true);
		});

		it('should only add axle controls for a PSV', () => {
			setup({ techRecord_vehicleType: VehicleTypes.PSV } as never);

			expect(component.form.contains('techRecord_axles')).toBe(true);
			expect(component.form.contains('techRecord_dimensions_axleSpacing')).toBe(false);
		});

		it('should not add axle controls for vehicles without axles', () => {
			setup({ techRecord_vehicleType: VehicleTypes.CAR } as never);

			expect(component.form.contains('techRecord_axles')).toBe(false);
		});

		it('should not add axle controls when not editing', () => {
			setup({ techRecord_vehicleType: VehicleTypes.HGV } as never, false);

			expect(component.form.contains('techRecord_axles')).toBe(false);
		});
	});

	describe('onCreateNewRecord', () => {
		it('should set the global errors and not create the record when the form is invalid', () => {
			setup({ techRecord_vehicleType: VehicleTypes.CAR } as never);
			component.form.addControl(
				'techRecord_vehicleClass_code' as never,
				new FormControl(null, () => ({ required: 'VIN is required' }))
			);
			const setErrors = vi.spyOn(errorService, 'setErrors');
			const dispatch = vi.spyOn(store, 'dispatch');

			component.onCreateNewRecord();

			expect(setErrors).toHaveBeenCalled();
			expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: createVehicleRecord.type }));
		});

		it('should clear the errors, sync the form and create the record when the form is valid', () => {
			const record = { techRecord_vehicleType: VehicleTypes.CAR } as never;
			setup(record);
			const clearErrors = vi.spyOn(errorService, 'clearErrors');
			const dispatch = vi.spyOn(store, 'dispatch');

			component.onCreateNewRecord();

			expect(clearErrors).toHaveBeenCalled();
			expect(technicalRecordService.updateEditingTechRecord).toHaveBeenCalled();
			expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: updateADRAdditionalExaminerNotes.type }));
			expect(dispatch).toHaveBeenCalledWith(clearADRDetailsBeforeUpdate());
			expect(dispatch).toHaveBeenCalledWith(createVehicleRecord({ vehicle: record }));
		});
	});

	describe('tags', () => {
		it.each([
			[VehicleTypes.HGV, ['Plates', 'Required', 'ADR']],
			[VehicleTypes.TRL, ['Plates', 'Required', 'ADR']],
			[VehicleTypes.LGV, ['Required', 'ADR']],
			[VehicleTypes.PSV, ['Required']],
			[VehicleTypes.SMALL_TRL, ['Required']],
			[VehicleTypes.CAR, ['Required']],
			[VehicleTypes.MOTORCYCLE, ['Required']],
		])('should return the filter tags for a %s', (type, tags) => {
			setup({ techRecord_vehicleType: type } as never);
			expect(component.tags()).toEqual(tags);
		});

		it('should return no tags for an unknown vehicle type', () => {
			setup({ techRecord_vehicleType: 'unknown' } as never);
			expect(component.tags()).toEqual([]);
		});
	});
});
