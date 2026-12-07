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
import { WeightsComponent } from '@forms/custom-sections-v2/weights/weights.component';
import { mockVehicleTechnicalRecord } from '@mocks/mock-vehicle-technical-record.mock';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { initialAppState } from '@store/index';
import { of } from 'rxjs';

describe('WeightsComponent', () => {
	let store: MockStore;
	let component: WeightsComponent;
	let componentRef: ComponentRef<WeightsComponent>;
	let fixture: ComponentFixture<WeightsComponent>;
	let controlContainer: ControlContainer;
	let formGroupDirective: FormGroupDirective;

	beforeEach(async () => {
		formGroupDirective = new FormGroupDirective([], []);
		formGroupDirective.form = new FormGroup({
			techRecord_axles: new FormControl([]),
			techRecord_grossGbWeight: new FormControl(),
			techRecord_grossEecWeight: new FormControl(),
			techRecord_grossDesignWeight: new FormControl(),
			techRecord_unladenWeight: new FormControl(),
			techRecord_grossKerbWeight: new FormControl(),
			techRecord_grossLadenWeight: new FormControl(),
			techRecord_trainGbWeight: new FormControl(),
			techRecord_trainEecWeight: new FormControl(),
			techRecord_trainDesignWeight: new FormControl(),
			techRecord_maxTrainGbWeight: new FormControl(),
			techRecord_maxTrainEecWeight: new FormControl(),
			techRecord_maxTrainDesignWeight: new FormControl(),
		});
		const mockTechRecord = { ...mockVehicleTechnicalRecord('hgv'), techRecord_axles: [] };

		await TestBed.configureTestingModule({
			imports: [FormsModule, ReactiveFormsModule, WeightsComponent],
			providers: [
				provideMockStore({ initialState: initialAppState }),
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: ControlContainer, useValue: formGroupDirective },
				{ provide: ActivatedRoute, useValue: { params: of([{ id: 1 }]) } },
				AxlesService,
			],
		}).compileComponents();

		store = TestBed.inject(MockStore);
		controlContainer = TestBed.inject(ControlContainer);

		fixture = TestBed.createComponent(WeightsComponent);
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
			component.ngOnInit();

			expect(parentFormSpy).toHaveBeenCalled();
		});

		it('should listen for changes to the gross kerb weight, and gross laden weight', () => {
			const handleGrossKerbWeightChangeSpy = vi.spyOn(component, 'handleGrossKerbWeightChange');
			const handleGrossLadenWeightChangeSpy = vi.spyOn(component, 'handleGrossLadenWeightChange');
			component.ngOnInit();

			expect(handleGrossKerbWeightChangeSpy).toHaveBeenCalled();
			expect(handleGrossLadenWeightChangeSpy).toHaveBeenCalled();
		});
	});

	describe('ngOnDestroy', () => {
		it('should detach its form from its parent form', () => {
			const spy = vi.spyOn(controlContainer.control as FormGroup, 'removeControl');
			component.ngOnDestroy();
			expect(spy).toHaveBeenCalled();
		});
	});

	describe('shouldDisplayFormControl', () => {
		it('should return true if the form control exists on the form', () => {
			const formSpy = vi.spyOn(component.form, 'get');
			const returnValue = component.shouldDisplayFormControl('techRecord_grossGbWeight');
			expect(formSpy).toHaveBeenCalled();
			expect(returnValue).toEqual(true);
		});

		it('should return false if the form control does not exists on the form', () => {
			const formSpy = vi.spyOn(component.form, 'get');
			const returnValue = component.shouldDisplayFormControl('techRecord_reasonForCreation');
			expect(formSpy).toHaveBeenCalled();
			expect(returnValue).toEqual(false);
		});
	});

	describe('PSV weight validation', () => {
		it.each([
			['techRecord_grossKerbWeight', 'Gross Kerb, Laden, GB max, Design Weight'],
			['techRecord_grossLadenWeight', 'Gross Kerb, Laden, GB max, Design Weight'],
			['techRecord_grossGbWeight', 'Gross Kerb, Laden, GB max, Design Weight'],
			['techRecord_grossDesignWeight', 'Gross Kerb, Laden, GB max, Design Weight'],
			['techRecord_maxTrainGbWeight', 'Train GB max, Design Weight'],
			['techRecord_trainDesignWeight', 'Train GB max, Design Weight'],
		] as const)('uses GB max in the validation error for %s', (field, label) => {
			const control = component.psvControls[field];
			control.setValue(99999);
			expect(control.errors).toBeNull();

			control.setValue(100000);
			expect(control.errors?.max).toEqual({
				error: `${label} must be less than or equal to 99999kg`,
				anchorLink: field,
				accordion: 'weights',
			});
		});

		it('displays GB max in axle, gross and train inline errors', () => {
			fixture.destroy();
			const axle = component.axlesService.generatePSVAxleForm({ axleNumber: 1 });
			formGroupDirective.form.setControl('techRecord_axles', new FormArray([axle]));
			fixture = TestBed.createComponent(WeightsComponent);
			component = fixture.componentInstance;
			componentRef = fixture.componentRef;
			componentRef.setInput('mode', Modes.EDIT);
			componentRef.setInput('techRecord', { ...mockVehicleTechnicalRecord('psv'), techRecord_axles: [] });
			fixture.detectChanges();

			axle.controls.weights_gbWeight.setValue(100000);
			component.form.get('techRecord_grossGbWeight')?.setValue(100000);
			component.form.get('techRecord_maxTrainGbWeight')?.setValue(100000);

			fixture.detectChanges();

			const element: HTMLElement = fixture.nativeElement;
			expect(element.querySelector('#Axle-1-weights-error')?.textContent).toContain(
				'Axle 1 Kerb, Laden, GB max, Design Weight must be less than or equal to 99999kg'
			);
			expect(element.querySelector('#gross-weight-error')?.textContent).toContain(
				'Gross Kerb, Laden, GB max, Design Weight must be less than or equal to 99999kg'
			);
			expect(element.querySelector('#train-weight-error')?.textContent).toContain(
				'Train GB max, Design Weight must be less than or equal to 99999kg'
			);
		});
	});

	describe('showAddAxleButton', () => {
		it('should return true if the noOfAxles is less than 10', () => {
			component.techRecord().techRecord_noOfAxles = 5;
			const returnValue = component.showAddAxleButton();
			expect(returnValue).toEqual(true);
		});

		it('should return false if the noOfAxles is 10 or more', () => {
			component.techRecord().techRecord_noOfAxles = 10;
			const returnValue = component.showAddAxleButton();
			expect(returnValue).toEqual(false);

			component.techRecord().techRecord_noOfAxles = 15;
			const returnValue2 = component.showAddAxleButton();
			expect(returnValue2).toEqual(false);
		});
	});

	describe('removeAxle', () => {
		it('should call the removeAxle function from the axlesService', () => {
			const removeAxleSpy = vi.spyOn(component.axlesService, 'removeAxle').mockImplementation();

			component.removeAxle(2);

			expect(removeAxleSpy).toHaveBeenCalled();
		});
	});

	describe('handleGrossKerbWeightChange', () => {
		it('should call the updateBrakeForces function from the store', () => {
			fixture.componentRef.setInput('mode', Modes.EDIT);
			fixture.componentRef.setInput('techRecord', { techRecord_vehicleType: 'psv' });
			const updateBrakeForcesSpy = vi.spyOn(store, 'dispatch');
			component.ngOnInit();
			component.form.patchValue({ techRecord_grossKerbWeight: undefined }); // simulate form initialisation
			component.form.patchValue({ techRecord_grossKerbWeight: 100 });

			expect(updateBrakeForcesSpy).toHaveBeenCalled();
		});
	});

	describe('handleGrossLadenWeightChange', () => {
		it('should call the updateBrakeForces function from the store', () => {
			fixture.componentRef.setInput('mode', Modes.EDIT);
			fixture.componentRef.setInput('techRecord', { techRecord_vehicleType: 'psv' });
			const updateBrakeForcesSpy = vi.spyOn(store, 'dispatch');
			component.ngOnInit();
			component.form.patchValue({ techRecord_grossLadenWeight: undefined }); // simulate form initialisation
			component.form.patchValue({ techRecord_grossLadenWeight: 100 });

			expect(updateBrakeForcesSpy).toHaveBeenCalled();
		});
	});

	describe('calculateGrossLadenWeight', () => {
		it('should return the gross laden weight, based on the gross kerb weight and the standing capacity', () => {
			const seatsUpperDeck = 22;
			const seatsLowerDeck = 22;
			const standingCapacity = 22;
			const manufactureYear = 1988;
			const grossKerbWeight = 100;

			component.form.patchValue({
				techRecord_seatsUpperDeck: seatsUpperDeck,
				techRecord_seatsLowerDeck: seatsLowerDeck,
				techRecord_manufactureYear: manufactureYear,
				techRecord_grossKerbWeight: grossKerbWeight,
				techRecord_standingCapacity: standingCapacity,
			});

			expect(component.calculateGrossLadenWeight()).toEqual(65);
		});
	});
});
