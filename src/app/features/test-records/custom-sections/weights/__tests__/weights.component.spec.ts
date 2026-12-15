import { Modes } from '@/src/app/models/modes.enum';
import { VehicleTypes } from '@/src/app/models/vehicle-tech-record.model';
import { TestService } from '@/src/app/services/test/test.service';
import { initialAppState } from '@/src/app/store';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-vehicle-type';
import { mockTestResult } from '@mocks/mock-test-result';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { techRecord } from '@store/technical-records';
import { toEditOrNotToEdit } from '@store/test-records';
import { WeightsComponent } from '../weights.component';

describe('WeightsComponent', () => {
	let fixture: ComponentFixture<WeightsComponent>;
	let component: WeightsComponent;
	let store: MockStore;
	let testService: TestService;

	const hgvResult = (): TestResultSchema => {
		const testResult = mockTestResult();
		return {
			...testResult,
			vehicleType: VehicleTypes.HGV,
			testTypes: [{ ...testResult.testTypes[0], testTypeId: '62' }],
		} as TestResultSchema;
	};

	const trlResult = (): TestResultSchema => ({ ...hgvResult(), vehicleType: VehicleTypes.TRL }) as TestResultSchema;

	const render = (testResult: TestResultSchema, record?: Partial<TechRecordType<'get'>>, mode = Modes.EDIT) => {
		store.overrideSelector(toEditOrNotToEdit, testResult);
		store.overrideSelector(techRecord, record as TechRecordType<'get'>);
		store.refreshState();
		testService.initialMode.set(Modes.EDIT);
		testService.mode.set(mode);
		fixture = TestBed.createComponent(WeightsComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	};

	const messages = (field: 'designGrossVehicleWeight' | 'designGrossTrainWeight' | 'designGrossAxleWeight') =>
		testService.form.weights[field]()
			.errors()
			.map((error) => error.message);

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [WeightsComponent],
			providers: [provideMockStore({ initialState: initialAppState })],
		}).compileComponents();

		store = TestBed.inject(MockStore);
		testService = TestBed.inject(TestService);
		testService.resetForm();
	});

	it('only shows the weights for roadworthiness tests on HGVs and TRLs', () => {
		render(hgvResult());
		expect(testService.form.weights().hidden()).toBe(false);

		render({ ...hgvResult(), testTypes: [{ ...hgvResult().testTypes[0], testTypeId: '94' }] });
		expect(testService.form.weights().hidden()).toBe(true);
	});

	it('requires the HGV weights when creating a test', () => {
		render(hgvResult());

		expect(messages('designGrossVehicleWeight')).toEqual(['Design gross vehicle weight is required']);
		expect(messages('designGrossTrainWeight')).toEqual(['Design gross train weight is required']);
		expect(testService.form.weights.designGrossAxleWeight().hidden()).toBe(true);
	});

	it('requires the TRL weights when creating a test', () => {
		render(trlResult());

		expect(messages('designGrossVehicleWeight')).toEqual(['Design gross vehicle weight is required']);
		expect(messages('designGrossAxleWeight')).toEqual(['Design total axle weight is required']);
		expect(testService.form.weights.designGrossTrainWeight().hidden()).toBe(true);
	});

	it('does not require the weights when amending a test', () => {
		render(hgvResult());
		testService.initialMode.set(Modes.AMEND);

		expect(messages('designGrossVehicleWeight')).toEqual([]);
		expect(messages('designGrossTrainWeight')).toEqual([]);
	});

	it.each([
		[0, 'Design gross vehicle weight must be greater than or equal to 1kg'],
		[100000, 'Design gross vehicle weight must be less than or equal to 99999kg'],
	])('validates a weight of %s', (weight, message) => {
		render(hgvResult());
		testService.form.weights.designGrossVehicleWeight().value.set(weight);

		expect(messages('designGrossVehicleWeight')).toEqual([message]);
	});

	it('pre-populates and disables the weights recorded on the tech record', () => {
		render(hgvResult(), {
			techRecord_vehicleType: VehicleTypes.HGV,
			techRecord_grossDesignWeight: 18000,
			techRecord_trainDesignWeight: 40000,
		} as Partial<TechRecordType<'get'>>);

		const weights = testService.form.weights;
		expect(weights.designGrossVehicleWeight().value()).toBe(18000);
		expect(weights.designGrossVehicleWeight().disabled()).toBe(true);
		expect(weights.designGrossTrainWeight().value()).toBe(40000);
		expect(weights.designGrossTrainWeight().disabled()).toBe(true);
		expect(fixture.nativeElement.textContent).not.toContain('Train weight not applicable');
	});

	it('pre-populates the design total axle weight of a TRL from its axles', () => {
		render(trlResult(), {
			techRecord_vehicleType: VehicleTypes.TRL,
			techRecord_axles: [{ weights_designWeight: 9000 }, { weights_designWeight: 8000 }],
		} as Partial<TechRecordType<'get'>>);

		const axleWeight = testService.form.weights.designGrossAxleWeight();
		expect(axleWeight.value()).toBe(17000);
		expect(axleWeight.disabled()).toBe(true);
		expect(testService.form.weights.designGrossVehicleWeight().disabled()).toBe(false);
	});

	it('saves the train weight as not applicable and removes the design gross train weight', () => {
		render(hgvResult());
		testService.form.weights.designGrossTrainWeight().value.set(40000);

		component.setTrainWeightNotApplicable(true);

		expect(testService.form.weights.designGrossTrainWeight().hidden()).toBe(true);
		expect(testService.value().weights).toEqual({ designTrainWeightRequired: 'N/A' });

		component.setTrainWeightNotApplicable(false);
		expect(testService.form.weights.designGrossTrainWeight().hidden()).toBe(false);
		expect(messages('designGrossTrainWeight')).toEqual(['Design gross train weight is required']);
	});

	it('omits the weights from the test result when none are recorded', () => {
		render(hgvResult());

		expect(testService.value().weights).toBeUndefined();
	});

	it('shows the train weight as not applicable in the summary', () => {
		render(
			{
				...hgvResult(),
				weights: { designGrossVehicleWeight: 18000, designTrainWeightRequired: 'N/A' },
			} as TestResultSchema,
			undefined,
			Modes.SUMMARY
		);

		expect(fixture.nativeElement.querySelector('#test-designGrossVehicleWeight').textContent.trim()).toBe('18000 kg');
		expect(fixture.nativeElement.querySelector('#test-designGrossTrainWeight').textContent.trim()).toBe(
			'Not applicable'
		);
		expect(fixture.nativeElement.querySelector('#test-designGrossAxleWeight')).toBeNull();
	});
});
