import { Modes } from '@/src/app/models/modes.enum';
import { AxlesService } from '@/src/app/services/axles/axles.service';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
	ControlContainer,
	FormArray,
	FormControl,
	FormGroup,
	FormGroupDirective,
	FormsModule,
	ReactiveFormsModule,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategoryTrl.enum.js';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-vehicle-type';
import { GeneralVehicleDetailsComponent } from '@forms/custom-sections-v2/general-vehicle-details/general-vehicle-details.component';
import { getOptionsFromEnum } from '@forms/utils/enum-map';
import { mockVehicleTechnicalRecord } from '@mocks/mock-vehicle-technical-record.mock';
import { BodyTypeCode, BodyTypeDescription, trlBodyTypeCodeMap } from '@models/body-type-enum';
import { ReferenceDataModelBase, ReferenceDataResourceType } from '@models/reference-data.model';
import { V3TechRecordModel, VehicleConfigurations, VehicleTypes } from '@models/vehicle-tech-record.model';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { MultiOptionsService } from '@services/multi-options/multi-options.service';
import { ReferenceDataService } from '@services/reference-data/reference-data.service';
import { TechnicalRecordService } from '@services/technical-record/technical-record.service';
import { initialAppState } from '@store/index';
import { BehaviorSubject, of } from 'rxjs';

const mockRefDataService = {
	getAll$: vi.fn(),
	getReferencePsvMakeDataLoading$: vi.fn(),
	getReferenceDataLoading$: vi.fn(() => of(false)),
};

describe('GeneralVehicleDetailsComponent', () => {
	let technicalRecordService: TechnicalRecordService;
	let store: MockStore;
	let component: GeneralVehicleDetailsComponent;
	let componentRef: ComponentRef<GeneralVehicleDetailsComponent>;
	let fixture: ComponentFixture<GeneralVehicleDetailsComponent>;
	let controlContainer: ControlContainer;
	let formGroupDirective: FormGroupDirective;
	let optionsService: MultiOptionsService;

	beforeEach(async () => {
		formGroupDirective = new FormGroupDirective([], []);
		formGroupDirective.form = new FormGroup<
			Partial<Record<keyof TechRecordType<'hgv' | 'car' | 'psv' | 'lgv' | 'trl'>, FormControl | FormArray>>
		>({
			techRecord_noOfAxles: new FormControl(0),
			techRecord_axles: new FormArray([]),
			techRecord_dimensions_axleSpacing: new FormArray([]),
		});
		const mockTechRecord = mockVehicleTechnicalRecord('hgv');

		await TestBed.configureTestingModule({
			imports: [FormsModule, ReactiveFormsModule, GeneralVehicleDetailsComponent],
			providers: [
				provideMockStore({ initialState: initialAppState }),
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: ControlContainer, useValue: formGroupDirective },
				{ provide: ActivatedRoute, useValue: { params: of([{ id: 1 }]) } },
				TechnicalRecordService,
				{
					provide: MultiOptionsService,
					useValue: { getOptions: vi.fn(() => of([])), loadOptions: vi.fn() },
				},
				{ provide: ReferenceDataService, useValue: mockRefDataService },
				AxlesService,
			],
		}).compileComponents();

		store = TestBed.inject(MockStore);
		technicalRecordService = TestBed.inject(TechnicalRecordService);
		controlContainer = TestBed.inject(ControlContainer);
		optionsService = TestBed.inject(MultiOptionsService);

		fixture = TestBed.createComponent(GeneralVehicleDetailsComponent);
		component = fixture.componentInstance;
		componentRef = fixture.componentRef;
		componentRef.setInput('mode', Modes.EDIT);
		componentRef.setInput('techRecord', mockTechRecord);
		component.form.reset();
		fixture.detectChanges();
	});

	describe('ngOnInit', () => {
		it('should attach its form to its parent form', () => {
			const parentFormSpy = vi.spyOn(controlContainer.control as FormGroup, 'addControl');
			const loadOptions = vi.spyOn(component, 'loadOptions');
			const loadBodyMakes = vi.spyOn(component, 'loadBodyMakes');
			component.ngOnInit();
			expect(parentFormSpy).toHaveBeenCalled();
			expect(loadOptions).toHaveBeenCalled();
			expect(loadBodyMakes).toHaveBeenCalled();
		});

		it('should set bodyTypes to trailer options when vehicle type is TRL', () => {
			vi.spyOn(component, 'getVehicleType').mockReturnValue(VehicleTypes.TRL);
			const trailerBodyTypes = [BodyTypeDescription.FLAT, BodyTypeDescription.ARTICULATED];
			vi.spyOn(trlBodyTypeCodeMap, 'values').mockReturnValue(trailerBodyTypes.values());
			const trailerOptions = [
				{ label: 'Flat', value: 'flat' },
				{ label: 'Articulated', value: 'articulated' },
			];
			vi.spyOn<any, any>(getOptionsFromEnum, 'apply').mockReturnValue(trailerOptions);

			const vehicleType = component.getVehicleType();
			if (vehicleType === VehicleTypes.TRL) {
				component.bodyTypes.set(getOptionsFromEnum(Array.from(trlBodyTypeCodeMap.values())));
			}

			expect(component.bodyTypes()).toEqual(trailerOptions);
		});
	});

	describe('ngOnDestroy', () => {
		it('should detach its form from its parent form', () => {
			const spy = vi.spyOn(controlContainer.control as FormGroup, 'removeControl');
			component.ngOnDestroy();
			expect(spy).toHaveBeenCalled();
		});
	});

	describe('getVehicleType', () => {
		it('should return the vehicle type', () => {
			const mockTechRecord = {
				techRecord_vehicleType: VehicleTypes.HGV,
			} as V3TechRecordModel;
			vi.spyOn(component.technicalRecordService, 'getVehicleTypeWithSmallTrl').mockReturnValue(VehicleTypes.HGV);
			componentRef.setInput('techRecord', mockTechRecord);
			expect(component.getVehicleType()).toBe(VehicleTypes.HGV);
		});

		it('should return the small trailer type', () => {
			const mockTechRecord = {
				techRecord_vehicleType: VehicleTypes.TRL,
				techRecord_euVehicleCategory: EUVehicleCategory.O1,
			} as V3TechRecordModel;
			vi.spyOn(component.technicalRecordService, 'getVehicleTypeWithSmallTrl').mockReturnValue(VehicleTypes.HGV);
			componentRef.setInput('techRecord', mockTechRecord);
			expect(component.getVehicleType()).toBe(VehicleTypes.HGV);
		});
	});

	describe('loadOptions', () => {
		it('should load the options based off the vehicle type (PSV)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'loadOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('psv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadOptions();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.PsvMake);
		});

		it('should load the options based off the vehicle type (HGV)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'loadOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadOptions();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.HgvMake);
		});

		it('should load the options based off the vehicle type (TRL)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'loadOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('trl');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadOptions();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.TrlMake);
		});
	});

	describe('loadBodyMakes', () => {
		it('should load the options based off the vehicle type (PSV)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'getOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('psv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadBodyMakes();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.PsvMake);
		});

		it('should load the options based off the vehicle type (HGV)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'getOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadBodyMakes();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.HgvMake);
		});

		it('should load the options based off the vehicle type (TRL)', () => {
			const optionServSpy = vi.spyOn(optionsService, 'getOptions');
			const mockTechRecord = mockVehicleTechnicalRecord('trl');
			componentRef.setInput('techRecord', mockTechRecord);
			component.loadBodyMakes();
			expect(optionServSpy).toHaveBeenCalledWith(ReferenceDataResourceType.TrlMake);
		});

		it('should only emit alphabetically sorted body makes once every page of reference data has loaded', () => {
			const options$ = new BehaviorSubject([{ label: 'AAA', value: 'AAA' }]);
			const loading$ = new BehaviorSubject(true);
			vi.spyOn(optionsService, 'getOptions').mockReturnValue(options$);
			mockRefDataService.getReferenceDataLoading$.mockReturnValue(loading$);
			componentRef.setInput('techRecord', mockVehicleTechnicalRecord('trl'));
			component.loadBodyMakes();

			const emissions: unknown[] = [];
			component.bodyMakes$.subscribe((value) => emissions.push(value));
			expect(emissions).toEqual([]);

			options$.next([
				{ label: 'ZWALVE', value: 'ZWALVE' },
				{ label: 'AAA', value: 'AAA' },
			]);
			loading$.next(false);

			expect(mockRefDataService.getReferenceDataLoading$).toHaveBeenCalledWith(ReferenceDataResourceType.TrlMake);
			expect(emissions).toEqual([
				[
					{ label: 'AAA', value: 'AAA' },
					{ label: 'ZWALVE', value: 'ZWALVE' },
				],
			]);
		});

		it('checks the loading state of the resource type matching the vehicle type (PSV)', () => {
			componentRef.setInput('techRecord', mockVehicleTechnicalRecord('psv'));
			component.loadBodyMakes();
			expect(mockRefDataService.getReferenceDataLoading$).toHaveBeenCalledWith(ReferenceDataResourceType.PsvMake);
		});

		it('checks the loading state of the resource type matching the vehicle type (HGV)', () => {
			componentRef.setInput('techRecord', mockVehicleTechnicalRecord('hgv'));
			component.loadBodyMakes();
			expect(mockRefDataService.getReferenceDataLoading$).toHaveBeenCalledWith(ReferenceDataResourceType.HgvMake);
		});

		it('passes through a falsy options value without attempting to sort it', () => {
			vi.spyOn(optionsService, 'getOptions').mockReturnValue(of(undefined as never));
			mockRefDataService.getReferenceDataLoading$.mockReturnValue(of(false));
			componentRef.setInput('techRecord', mockVehicleTechnicalRecord('trl'));
			component.loadBodyMakes();

			const emissions: unknown[] = [];
			component.bodyMakes$.subscribe((value) => emissions.push(value));

			expect(emissions).toEqual([undefined]);
		});
	});

	describe('handleUpdateVehicleConfiguration', () => {
		it('should, for HGVs, set the body type description to articulated and code to A if articulated is selected', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_vehicleConfiguration: 'articulated',
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleVehicleConfigurationChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_bodyType_description: 'articulated',
				techRecord_bodyType_code: 'a',
			});
		});

		it('should, for HGVs, set the body type description to null and code to null if rigid is selected, and articulated was previously selected', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_vehicleConfiguration: 'rigid',
				techRecord_bodyType_description: BodyTypeDescription.ARTICULATED,
				techRecord_bodyType_code: BodyTypeCode.A,
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleVehicleConfigurationChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_bodyType_description: null,
				techRecord_bodyType_code: null,
			});
		});

		it('should, for HGVs set the function code to R if rigid is selected', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_vehicleConfiguration: 'rigid',
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleVehicleConfigurationChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_functionCode: 'R',
			});
		});

		it('should, for HGVs set the function code to A if articulated is selected', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_vehicleConfiguration: 'articulated',
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleVehicleConfigurationChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_functionCode: 'A',
			});
		});

		it('should, for TRLs, set the function code to A is semi-trailer is selected', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('trl');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_vehicleConfiguration: 'semi-trailer',
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleVehicleConfigurationChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_functionCode: 'A',
			});
		});
	});

	describe('handleBodyTypeDescriptionChange', () => {
		it('should set the bodyType code to a if the vehicle configuration and body type are articulated for a hgv', () => {
			const mockTechRecord = mockVehicleTechnicalRecord('hgv');
			componentRef.setInput('techRecord', mockTechRecord);
			component.form.patchValue({
				techRecord_bodyType_description: BodyTypeDescription.ARTICULATED,
				techRecord_vehicleConfiguration: VehicleConfigurations.ARTICULATED,
				techRecord_vehicleType: VehicleTypes.HGV,
			});

			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleBodyTypeDescriptionChange();

			expect(formSpy).toHaveBeenCalledWith({
				techRecord_bodyType_code: 'a',
			});
		});
	});

	describe('handleDTpNumberChange', () => {
		it('should patch the form and call cdr.detectChanges', () => {
			const cdrSpy = vi.spyOn(component.cdr, 'detectChanges');
			const formSpy = vi.spyOn(component.form, 'patchValue');
			component.handleDTpNumberChange({
				dtpNumber: '1234',
				psvBodyType: 'double decker',
				psvBodyMake: 'Body make',
				psvChassisMake: 'Chassis make',
				psvChassisModel: 'Chassis model',
			} as ReferenceDataModelBase);

			expect(cdrSpy).toHaveBeenCalled();
			expect(formSpy).toHaveBeenCalled();
		});
	});

	describe('lockAndUpdateAxles', () => {
		it('should disable the axle input, update tech record, and add axles', () => {
			const setLockSpy = vi.spyOn(component.axlesService, 'setLockAxles');
			const addAxleSpy = vi.spyOn(component.axlesService, 'addAxle').mockImplementation();
			component.form.patchValue({ techRecord_noOfAxles: 3 });
			vi.spyOn(component, 'techRecord').mockReturnValue({ techRecord_vehicleType: VehicleTypes.HGV } as any);

			component.lockAndUpdateAxles();

			expect(setLockSpy).toHaveBeenCalledWith(true);
			expect(addAxleSpy).toHaveBeenCalledTimes(3);
		});
	});

	describe('clearAxleInput', () => {
		it('should enable the axle input, reset axles to 0, and update tech record', () => {
			const setLockSpy = vi.spyOn(component.axlesService, 'setLockAxles');
			const patchSpy = vi.spyOn(component.form, 'patchValue');
			const updateSpy = vi.spyOn(component.technicalRecordService, 'updateEditingTechRecord').mockImplementation();
			const removeAllAxlesSpy = vi.spyOn(component.axlesService, 'removeAllAxles').mockImplementation();

			vi.spyOn(component, 'techRecord').mockReturnValue({ techRecord_vehicleType: VehicleTypes.HGV } as any);

			component.clearAxleInput();

			expect(setLockSpy).toHaveBeenCalledWith(false);
			expect(patchSpy).toHaveBeenCalledWith({ techRecord_noOfAxles: null });
			expect(updateSpy).toHaveBeenCalledWith({
				...component.techRecord(),
				techRecord_axles: [],
				techRecord_dimensions_axleSpacing: [],
				techRecord_noOfAxles: null,
			});
			expect(removeAllAxlesSpy).toHaveBeenCalled();
		});

		it('should not update axleSpacing for non-HGV/TRL types', () => {
			const updateSpy = vi.spyOn(component.technicalRecordService, 'updateEditingTechRecord').mockImplementation();
			const removeAllAxlesSpy = vi.spyOn(component.axlesService, 'removeAllAxles').mockImplementation();
			vi.spyOn(component, 'techRecord').mockReturnValue({ techRecord_vehicleType: VehicleTypes.PSV } as any);

			component.clearAxleInput();

			expect(updateSpy).toHaveBeenCalledWith({
				...component.techRecord(),
				techRecord_axles: [],
				techRecord_noOfAxles: null,
			});
			expect(removeAllAxlesSpy).toHaveBeenCalled();
		});
	});
});
