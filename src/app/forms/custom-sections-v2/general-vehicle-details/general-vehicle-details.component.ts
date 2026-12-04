import { NoSpaceDirective } from '@/src/app/directives/app-no-space/app-no-space.directive';
import { NumberOnlyDirective } from '@/src/app/directives/app-number-only/app-number-only.directive';
import { ToUppercaseDirective } from '@/src/app/directives/app-to-uppercase/app-to-uppercase.directive';
import { TrimWhitespaceDirective } from '@/src/app/directives/app-trim-whitespace/app-trim-whitespace.directive';
import { FilterByTagsDirective } from '@/src/app/directives/filter-by-tags/filter-by-tags.directive';
import { Modes } from '@/src/app/models/modes.enum';
import { TechnicalRecordChangesService } from '@/src/app/services/technical-record/technical-record-change.service';
import { AsyncPipe } from '@angular/common';
import {
	ChangeDetectionStrategy,
	ChangeDetectorRef,
	Component,
	DestroyRef,
	OnDestroy,
	OnInit,
	computed,
	effect,
	inject,
	input,
	signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { EUVehicleCategory } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/euVehicleCategory.enum.js';
import { VehicleClassDescription } from '@dvsa/cvs-type-definitions/types/v3/tech-record/enums/vehicleClassDescription.enum.js';
import { TechRecordType } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-vehicle-type';
import { TechRecordType as TechRecordTypeVerb } from '@dvsa/cvs-type-definitions/types/v3/tech-record/tech-record-verb';
import { GovukFormGroupAutocompleteComponent } from '@forms/components/govuk-form-group-autocomplete/govuk-form-group-autocomplete.component';
import { GovukFormGroupDateComponent } from '@forms/components/govuk-form-group-date/govuk-form-group-date.component';
import { GovukFormGroupInputComponent } from '@forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupRadioComponent } from '@forms/components/govuk-form-group-radio/govuk-form-group-radio.component';
import { GovukFormGroupSelectComponent } from '@forms/components/govuk-form-group-select/govuk-form-group-select.component';
import { EditBaseComponent } from '@forms/custom-sections/edit-base-component/edit-base-component';
import { getOptionsFromEnum, getSortedOptionsFromEnum } from '@forms/utils/enum-map';
import { AdrValidatorsService } from '@forms/validators/adr-validators.service';
import {
	BodyTypeCode,
	BodyTypeDescription,
	articulatedHgvBodyTypeCodeMap,
	hgvBodyTypeCodeMap,
	trlBodyTypeCodeMap,
	vehicleBodyTypeCodeMap,
	vehicleBodyTypeDescriptionMap,
} from '@models/body-type-enum';
import {
	ALL_VEHICLE_CONFIGURATION_OPTIONS,
	FRAME_DESCRIPTION_OPTIONS,
	FUNCTION_CODE_OPTIONS,
	HGV_PSV_VEHICLE_CONFIGURATION_OPTIONS,
	MONTHS,
	MOTORCYCLE_VEHICLE_CLASS_DESCRIPTION_OPTIONS,
	MultiOptions,
	TRL_VEHICLE_CONFIGURATION_OPTIONS,
	VEHICLE_SUBCLASS_OPTIONS,
} from '@models/options.model';
import { PsvMake, ReferenceDataModelBase, ReferenceDataResourceType } from '@models/reference-data.model';
import { VehicleConfiguration } from '@models/vehicle-configuration.enum';
import { V3TechRecordModel, VehicleTypes } from '@models/vehicle-tech-record.model';
import { AxlesService } from '@services/axles/axles.service';
import { FormNodeWidth } from '@services/dynamic-forms/dynamic-form.types';
import { MultiOptionsService } from '@services/multi-options/multi-options.service';
import { ReferenceDataService } from '@services/reference-data/reference-data.service';
import { selectReferenceDataByResourceKey } from '@store/reference-data';
import { combineLatest, filter, map, of, skipWhile, switchMap, take } from 'rxjs';
import { GovukCheckboxGroupComponent } from '../../components/govuk-checkbox-group/govuk-checkbox-group.component';

@Component({
	selector: 'app-general-vehicle-details',
	templateUrl: './general-vehicle-details.component.html',
	styleUrls: ['./general-vehicle-details.component.scss'],
	imports: [
		GovukFormGroupDateComponent,
		ReactiveFormsModule,
		GovukFormGroupInputComponent,
		AsyncPipe,
		GovukFormGroupSelectComponent,
		GovukFormGroupRadioComponent,
		ToUppercaseDirective,
		GovukCheckboxGroupComponent,
		GovukFormGroupAutocompleteComponent,
		TrimWhitespaceDirective,
		NumberOnlyDirective,
		NoSpaceDirective,
		FilterByTagsDirective,
	],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralVehicleDetailsComponent extends EditBaseComponent implements OnInit, OnDestroy {
	protected readonly Modes = Modes;
	protected readonly FormNodeWidth = FormNodeWidth;
	protected readonly VehicleTypes = VehicleTypes;
	protected readonly FUNCTION_CODE_OPTIONS = FUNCTION_CODE_OPTIONS;
	protected readonly VEHICLE_SUBCLASS_OPTIONS = VEHICLE_SUBCLASS_OPTIONS;
	protected readonly MONTHS = MONTHS;
	protected readonly FRAME_DESCRIPTION_OPTIONS = FRAME_DESCRIPTION_OPTIONS;
	protected readonly MOTORCYCLE_VEHICLE_CLASS_DESCRIPTION_OPTIONS = MOTORCYCLE_VEHICLE_CLASS_DESCRIPTION_OPTIONS;

	optionsService = inject(MultiOptionsService);
	destroyRef = inject(DestroyRef);
	referenceDataService = inject(ReferenceDataService);
	cdr = inject(ChangeDetectorRef);
	axlesService = inject(AxlesService);
	tcs = inject(TechnicalRecordChangesService);
	adrValidators = inject(AdrValidatorsService);

	readonly bodyTypes = signal<MultiOptions>([]);
	bodyMakes$ = of<MultiOptions | undefined>([]);
	dtpNumbers$ = combineLatest([
		this.referenceDataService.getAll$(ReferenceDataResourceType.PsvMake),
		this.referenceDataService.getReferencePsvMakeDataLoading$(),
	]).pipe(
		skipWhile(([, loading]) => loading),
		take(1),
		map(([data]) => data?.map((option) => option.resourceKey) ?? [])
	);

	techRecord = input.required<V3TechRecordModel>();
	filters = input<string[]>([]);
	mode = input.required<Modes>();
	readonly isAxlesDisabled = this.axlesService.lockAxles$;

	form = this.fb.group({});

	constructor() {
		super();

		// isAxlesDisabled is the service signal itself, so this effect only carries the side effect
		effect(() => {
			this.isAxlesDisabled()
				? this.form.get('techRecord_noOfAxles')?.disable()
				: this.form.get('techRecord_noOfAxles')?.enable();
		});
	}

	ngOnInit(): void {
		this.addControls(this.controlsBasedOffVehicleType, this.form);

		// Attach all form controls to parent
		this.init(this.form);

		this.loadOptions();
		this.loadBodyMakes();

		const vehicleConfigurationControl = this.form.get('techRecord_vehicleConfiguration');
		vehicleConfigurationControl?.valueChanges
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.handleVehicleConfigurationChange());

		const bodyTypeControl = this.form.get('techRecord_bodyType_description');
		bodyTypeControl?.valueChanges
			.pipe(takeUntilDestroyed(this.destroyRef))
			.subscribe(() => this.handleBodyTypeDescriptionChange());

		if (this.techRecord().techRecord_vehicleType === VehicleTypes.PSV) {
			this.form
				.get('techRecord_brakes_dtpNumber')
				?.valueChanges.pipe(
					takeUntilDestroyed(this.destroyRef),
					switchMap((value) => {
						return this.store.select(
							selectReferenceDataByResourceKey(ReferenceDataResourceType.PsvMake, value as string)
						);
					})
				)
				.subscribe((value) => {
					if (value) {
						this.handleDTpNumberChange(value);
					}
				});
		}

		const vehicleType = this.getVehicleType();
		if (vehicleType === VehicleTypes.TRL) {
			this.bodyTypes.set(getSortedOptionsFromEnum(Array.from(trlBodyTypeCodeMap.values()).flat()));
		}

		// Prepopulate form with current tech record
		this.form.patchValue(this.techRecord());

		const manufactureYearControl = this.form.get('techRecord_manufactureYear');
		manufactureYearControl?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((val) => {
			let str = val == null ? '' : String(val);
			// remove non-digits and limit to 4 chars
			str = str.replace(/\D+/g, '').slice(0, 4);
			const parsed = str === '' ? null : Number(str);
			// only patch when different to avoid loop
			if (manufactureYearControl.getRawValue() !== parsed) {
				if (manufactureYearControl) {
					(manufactureYearControl as unknown as FormControl<number | null>).patchValue(parsed, { emitEvent: false });
				}
			}
		});
	}

	get controlsBasedOffVehicleType() {
		switch (this.getVehicleType()) {
			case VehicleTypes.HGV:
				return this.hgvFields;
			case VehicleTypes.PSV:
				return this.psvFields;
			case VehicleTypes.TRL:
				return this.trlFields;
			case VehicleTypes.SMALL_TRL:
				return this.smallTrlFields;
			case VehicleTypes.LGV:
				return this.lgvFields;
			case VehicleTypes.CAR:
				return this.carFields;
			case VehicleTypes.MOTORCYCLE:
				return this.motorcycleFields;
			default:
				return {};
		}
	}

	get hgvFields(): Partial<Record<keyof TechRecordType<'hgv'>, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.HGV, disabled: true }),
			techRecord_vehicleClass_description: this.fb.control<string | null>({
				value: VehicleClassDescription.HeavyGoodsVehicle,
				disabled: true,
			}),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_make: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(50, 'Body make', 'general-vehicle-details', 'techRecord_make'),
				this.adrValidators.requiredWithDangerousGoods('Body make', 'general-vehicle-details'),
			]),
			techRecord_model: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(30, 'Body model', 'general-vehicle-details', 'techRecord_model'),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(null, [
				this.commonValidators.required(
					'Vehicle configuration',
					'general-vehicle-details',
					'techRecord_vehicleConfiguration'
				),
			]),
			techRecord_bodyType_code: this.fb.control<string | null>(null),
			techRecord_bodyType_description: this.fb.control<string | null>(null, [
				this.commonValidators.required('Body type', 'general-vehicle-details', 'techRecord_bodyType_description'),
			]),
			techRecord_functionCode: this.fb.control<string | null>(null),
			techRecord_conversionRefNo: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(
					10,
					'Conversion reference number',
					'general-vehicle-details',
					'techRecord_conversionRefNo'
				),
				this.commonValidators.pattern(
					'^[A-Z0-9 ]{0,10}$',
					'Conversion reference number must only include numbers and letters A to Z',
					'general-vehicle-details',
					'techRecord_conversionRefNo'
				),
			]),
			techRecord_euVehicleCategory: this.fb.control<string | null>(null),
			techRecord_noOfAxles: this.fb.control<number | null>(
				{ value: null, disabled: false },
				{
					validators: [
						this.commonValidators.range(2, 10, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
					],
					updateOn: 'blur',
				}
			),
		};
	}

	get psvFields(): Partial<Record<keyof TechRecordType<'psv'>, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.PSV, disabled: true }),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_brakes_dtpNumber: this.fb.control<string | null>(null, [
				this.commonValidators.required('DTp number', 'general-vehicle-details', 'techRecord_brakes_dtpNumber'),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(null, [
				this.commonValidators.required(
					'Vehicle configuration',
					'general-vehicle-details',
					'techRecord_vehicleConfiguration'
				),
			]),
			techRecord_chassisMake: this.fb.control<string | null>({ value: null, disabled: true }, []),
			techRecord_chassisModel: this.fb.control<string | null>({ value: null, disabled: true }, []),
			techRecord_bodyMake: this.fb.control<string | null>({ value: null, disabled: true }),
			techRecord_bodyModel: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(20, 'Body model', 'general-vehicle-details', 'techRecord_bodyModel'),
			]),
			techRecord_bodyType_code: this.fb.control<string | null>(null),
			techRecord_bodyType_description: this.fb.control<string | null>({ value: null, disabled: true }, [
				this.commonValidators.required('Body type', 'general-vehicle-details', 'techRecord_bodyType_description'),
			]),
			techRecord_modelLiteral: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(30, 'Model literal', 'general-vehicle-details', 'techRecord_modelLiteral'),
			]),
			techRecord_functionCode: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(1, 'Function code', 'general-vehicle-details', 'techRecord_functionCode'),
			]),
			techRecord_conversionRefNo: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(
					10,
					'Conversion reference number',
					'general-vehicle-details',
					'techRecord_conversionRefNo'
				),
				this.commonValidators.pattern(
					'^[A-Z0-9 ]{0,10}$',
					'Conversion reference number must only include numbers and letters A to Z',
					'general-vehicle-details',
					'techRecord_conversionRefNo'
				),
			]),
			techRecord_euVehicleCategory: this.fb.control<string | null>(null),
			techRecord_noOfAxles: this.fb.control<number | null>(
				{ value: null, disabled: false },
				{
					validators: [
						this.commonValidators.range(2, 10, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
					],
					updateOn: 'blur',
				}
			),
		};
	}

	get trlFields(): Partial<Record<keyof TechRecordType<'trl'>, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.TRL, disabled: true }),
			techRecord_vehicleClass_description: this.fb.control<string | null>({
				value: VehicleClassDescription.Trailer,
				disabled: true,
			}),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_manufactureMonth: this.fb.control<string | null>(null),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_firstUseDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first use', 'techRecord_firstUseDate', 'general-vehicle-details'),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(null, [
				this.commonValidators.required(
					'Vehicle configuration',
					'general-vehicle-details',
					'techRecord_vehicleConfiguration'
				),
			]),
			techRecord_frameDescription: this.fb.control<string | null>(null),
			techRecord_make: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(50, 'Body make', 'general-vehicle-details', 'techRecord_make'),
				this.adrValidators.requiredWithDangerousGoods('Body make', 'general-vehicle-details'),
			]),
			techRecord_model: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(30, 'Body model', 'general-vehicle-details', 'techRecord_model'),
			]),
			techRecord_bodyType_code: this.fb.control<string | null>(null),
			techRecord_bodyType_description: this.fb.control<string | null>(null, [
				this.commonValidators.required('Body type', 'general-vehicle-details', 'techRecord_bodyType_description'),
			]),
			techRecord_functionCode: this.fb.control<string | null>(null),
			techRecord_conversionRefNo: this.fb.control<string | null>(null, [
				this.commonValidators.maxLength(10, 'Conversion reference number'),
				this.commonValidators.pattern(
					'^[A-Z0-9 ]{0,10}$',
					'Conversion reference number must only include numbers and letters A to Z',
					'general-vehicle-details',
					'techRecord_conversionRefNo'
				),
			]),
			techRecord_euVehicleCategory: this.fb.control<string | null>(null),
			techRecord_noOfAxles: this.fb.control<number | null>(
				{ value: null, disabled: false },
				{
					validators: [
						this.commonValidators.range(1, 10, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
					],
					updateOn: 'blur',
				}
			),
		};
	}

	get lgvFields(): Partial<Record<keyof TechRecordType<'lgv'>, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.LGV, disabled: true }),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(
				{ value: VehicleConfiguration.OTHER, disabled: true },
				[
					this.commonValidators.required(
						'Vehicle configuration',
						'general-vehicle-details',
						'techRecord_vehicleConfiguration'
					),
				]
			),
			techRecord_vehicleSubclass: this.fb.control<string[] | undefined>({ value: undefined, disabled: false }),
			techRecord_euVehicleCategory: this.fb.control<string | null>({ value: EUVehicleCategory.N1, disabled: true }),
			techRecord_noOfAxles: this.fb.control<number | null>(2, [
				this.commonValidators.range(2, 20, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
			]),
		};
	}

	get carFields(): Partial<Record<keyof TechRecordType<'car'>, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.CAR, disabled: true }),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(
				{ value: VehicleConfiguration.OTHER, disabled: true },
				[
					this.commonValidators.required(
						'Vehicle configuration',
						'general-vehicle-details',
						'techRecord_vehicleConfiguration'
					),
				]
			),
			// default subclass to undefined as null is not allowed and an emtpy array creates a complete record instead of skeleton
			techRecord_vehicleSubclass: this.fb.control<string[] | undefined>({ value: undefined, disabled: false }),
			techRecord_euVehicleCategory: this.fb.control<string | null>({ value: EUVehicleCategory.M1, disabled: true }),
			techRecord_noOfAxles: this.fb.control<number | null>(2, [
				this.commonValidators.range(2, 20, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
			]),
		};
	}

	get smallTrlFields(): Partial<Record<any, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.SMALL_TRL, disabled: true }),
			techRecord_manufactureMonth: this.fb.control<string | null>(null),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(null),
			techRecord_vehicleClass_description: this.fb.control<string | null>({ value: 'trailer', disabled: true }),
			techRecord_euVehicleCategory: this.fb.control<string | null>(EUVehicleCategory.O1),
			techRecord_noOfAxles: this.fb.control<number | null>(null, [
				this.commonValidators.range(1, 10, 'Number of axles', 'general-vehicle-details', 'techRecord_noOfAxles'),
			]),
		};
	}

	// currently typed as string due to wrong typing of motorcycle, as it has a skeleton car in its place
	// get motorcycleFields(): Partial<Record<keyof TechRecordType<'motorcycle'>, FormControl>> {
	get motorcycleFields(): Partial<Record<string, FormControl>> {
		return {
			techRecord_vehicleType: this.fb.control<VehicleTypes | null>({ value: VehicleTypes.MOTORCYCLE, disabled: true }),
			techRecord_manufactureYear: this.fb.control<number | null>(null, [
				this.commonValidators.min(
					1000,
					'Year of manufacture',
					'',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
				this.commonValidators.xYearsAfterCurrent(
					1,
					'Year of manufacture',
					'general-vehicle-details',
					'techRecord_manufactureYear'
				),
			]),
			techRecord_regnDate: this.fb.control<string | null>(null, [
				this.commonValidators.date('Date of first registration', 'techRecord_regnDate', 'general-vehicle-details'),
			]),
			techRecord_vehicleConfiguration: this.fb.control<VehicleConfiguration | null>(
				{ value: VehicleConfiguration.OTHER, disabled: true },
				[
					this.commonValidators.required(
						'Vehicle configuration',
						'general-vehicle-details',
						'techRecord_vehicleConfiguration'
					),
				]
			),
			techRecord_vehicleClass_description: this.fb.control<string | null>(null, [
				this.commonValidators.required(
					'Vehicle class',
					'general-vehicle-details',
					'techRecord_vehicleClass_description'
				),
			]),
			techRecord_euVehicleCategory: this.fb.control<string | null>({ value: null, disabled: false }),
			techRecord_numberOfWheelsDriven: this.fb.control<number | null>(null, [
				this.commonValidators.max(
					10,
					'Number of wheels driven',
					'',
					'general-vehicle-details',
					'techRecord_numberOfWheelsDriven'
				),
			]),
			techRecord_noOfAxles: this.fb.control<number | null>(2, [
				this.commonValidators.max(10, 'Number of axles', '', 'general-vehicle-details', 'techRecord_noOfAxles'),
			]),
		};
	}

	get vehicleConfigurationOptions() {
		switch (this.getVehicleType()) {
			case VehicleTypes.HGV:
			case VehicleTypes.PSV:
				return HGV_PSV_VEHICLE_CONFIGURATION_OPTIONS;
			case VehicleTypes.TRL:
			case VehicleTypes.SMALL_TRL:
				return TRL_VEHICLE_CONFIGURATION_OPTIONS;
			default:
				return ALL_VEHICLE_CONFIGURATION_OPTIONS;
		}
	}

	getVehicleType(): VehicleTypes {
		return this.technicalRecordService.getVehicleTypeWithSmallTrl(this.techRecord());
	}

	shouldDisplayFormControl(formControlName: string) {
		if (!this.form.get(formControlName)) return false;
		return this.mode() === Modes.SUMMARY ? this.tcs.hasChanged(formControlName) : true;
	}

	ngOnDestroy(): void {
		// Detach all form controls from parent
		this.destroy(this.form);
	}

	// Computed rather than getters: a getter hands the template a new array on every change
	// detection pass, which re-writes the tagNames input and re-runs the filter directive's effect
	// for no reason.
	readonly dateOfFirstRegistrationFilterOptions = computed(() => {
		switch (this.getVehicleType()) {
			case VehicleTypes.TRL:
				return [];
			default:
				return ['Plates'];
		}
	});

	readonly euVehicleCategoryFilterOptions = computed(() => {
		switch (this.getVehicleType() as VehicleTypes) {
			case VehicleTypes.SMALL_TRL:
				return ['Required'];
			default:
				return [];
		}
	});

	readonly bodyTypeFilterOptions = computed(() => {
		switch (this.getVehicleType()) {
			case VehicleTypes.HGV:
			case VehicleTypes.TRL:
				return ['Required'];
			default:
				return [];
		}
	});

	// Returns a local copy of the bodyMake options
	loadBodyMakes() {
		switch (this.techRecord().techRecord_vehicleType) {
			case VehicleTypes.HGV:
				this.bodyMakes$ = this.getBodyMakeOptions(ReferenceDataResourceType.HgvMake);
				break;
			case VehicleTypes.PSV:
				this.bodyMakes$ = this.getBodyMakeOptions(ReferenceDataResourceType.PsvMake);
				break;
			case VehicleTypes.TRL:
				this.bodyMakes$ = this.getBodyMakeOptions(ReferenceDataResourceType.TrlMake);
				break;
		}
	}

	// Body makes are paginated; the autocomplete only enhances once, so wait until every page has loaded
	private getBodyMakeOptions(resourceType: ReferenceDataResourceType) {
		return combineLatest([
			this.optionsService.getOptions(resourceType),
			this.referenceDataService.getReferenceDataLoading$(resourceType),
		]).pipe(
			filter(([, loading]) => !loading),
			map(([options]) =>
				options
					? [...options].sort((a, b) =>
							String(a.label).localeCompare(String(b.label), undefined, { sensitivity: 'base' })
						)
					: options
			)
		);
	}

	handleVehicleConfigurationChange() {
		const vehicleType = this.techRecord()?.techRecord_vehicleType;
		const vehicleConfigurationControl = this.form.get('techRecord_vehicleConfiguration');
		const vehicleConfigurationValue = vehicleConfigurationControl?.getRawValue() as VehicleConfiguration;

		if (!vehicleConfigurationValue) {
			return;
		}

		if (vehicleType === VehicleTypes.HGV) {
			if (vehicleConfigurationValue === null) {
				this.bodyTypes.set([]);
			}

			// When vehicle configuration is set to articulated, update the body type description and code
			if (vehicleConfigurationValue === VehicleConfiguration.ARTICULATED) {
				this.bodyTypes.set(getOptionsFromEnum(Array.from(articulatedHgvBodyTypeCodeMap.values()).flat().sort()));

				this.form.patchValue({
					techRecord_bodyType_description: BodyTypeDescription.ARTICULATED,
					techRecord_bodyType_code: BodyTypeCode.A,
				});
			}

			// When vehicle configuration is rigid, clear artic body description and code
			if (vehicleConfigurationValue === VehicleConfiguration.RIGID) {
				this.bodyTypes.set(getOptionsFromEnum(Array.from(hgvBodyTypeCodeMap.values()).flat().sort()));

				const bodyTypeCode = this.form.get('techRecord_bodyType_code')?.getRawValue();
				const bodyTypeDescription = this.form.get('techRecord_bodyType_description')?.getRawValue();

				if (bodyTypeCode === BodyTypeCode.A && bodyTypeDescription === BodyTypeDescription.ARTICULATED) {
					this.form.patchValue({
						techRecord_bodyType_description: null,
						techRecord_bodyType_code: null,
					});
				}
			}
		}

		const functionCodes: Record<string, string> = {
			rigid: 'R',
			articulated: 'A',
			'semi-trailer': 'A',
		};

		const functionCode = functionCodes[vehicleConfigurationValue];

		if (functionCode) {
			this.form.patchValue({
				techRecord_functionCode: functionCode,
			});
		}
	}

	// Makes network requests to grab the body make options
	loadOptions(): void {
		if (this.techRecord().techRecord_vehicleType === VehicleTypes.HGV) {
			this.optionsService.loadOptions(ReferenceDataResourceType.HgvMake);
		} else if (this.techRecord().techRecord_vehicleType === VehicleTypes.PSV) {
			this.optionsService.loadOptions(ReferenceDataResourceType.PsvMake);
		} else {
			this.optionsService.loadOptions(ReferenceDataResourceType.TrlMake);
		}
	}

	handleBodyTypeDescriptionChange() {
		const bodyType = this.form.get('techRecord_bodyType_description')?.getRawValue();
		const vehicleType = this.techRecord().techRecord_vehicleType;
		const bodyConfig = vehicleType === 'hgv' ? `${this.techRecord().techRecord_vehicleConfiguration}Hgv` : vehicleType;
		const bodyTypes = vehicleBodyTypeDescriptionMap.get(bodyConfig as VehicleTypes) as Map<
			BodyTypeDescription,
			BodyTypeCode
		>;
		this.form.patchValue({
			techRecord_bodyType_code: bodyTypes?.get(bodyType as BodyTypeDescription),
		});
	}

	handleDTpNumberChange(refData: ReferenceDataModelBase) {
		const modelBase = refData as PsvMake;
		if (modelBase?.dtpNumber && modelBase?.dtpNumber.length >= 4 && refData) {
			const code = modelBase.psvBodyType.toLowerCase() as BodyTypeCode;
			const changes = {
				techRecord_bodyType_code: code,
				techRecord_bodyType_description: vehicleBodyTypeCodeMap.get(VehicleTypes.PSV)?.get(code),
				techRecord_bodyMake: modelBase.psvBodyMake,
				techRecord_chassisMake: modelBase.psvChassisMake,
				techRecord_chassisModel: modelBase.psvChassisModel,
			};
			this.form.patchValue(changes);
			this.technicalRecordService.updateEditingTechRecord(changes as TechRecordTypeVerb<'put'>);
			this.cdr.detectChanges();
		}
	}

	lockAndUpdateAxles() {
		const control = this.form.get('techRecord_noOfAxles');
		control?.markAsTouched();
		control?.updateValueAndValidity();

		const noOfAxles = control?.getRawValue() ?? 0;
		if (noOfAxles > 10) return;

		const techRecord = this.techRecord() as TechRecordType<'hgv' | 'psv' | 'trl'>;
		const vehicleType = techRecord.techRecord_vehicleType;

		// Prevent axles from being added when there is only one axle
		if ((vehicleType === VehicleTypes.HGV || vehicleType === VehicleTypes.PSV) && noOfAxles === 1) {
			return;
		}

		this.axlesService.setLockAxles(true);

		Array.from({ length: noOfAxles }, (_, i) => i + 1).forEach(() => {
			this.axlesService.addAxle(this.parent, vehicleType);
		});
	}

	clearAxleInput() {
		this.axlesService.setLockAxles(false);

		// logic to clear axles from other sections
		const vehicleType = (this.techRecord() as TechRecordType<'hgv' | 'psv' | 'trl'>).techRecord_vehicleType;
		const isHGVorTRL = vehicleType === VehicleTypes.HGV || vehicleType === VehicleTypes.TRL;
		this.form.patchValue({ techRecord_noOfAxles: null });
		this.technicalRecordService.updateEditingTechRecord({
			...this.techRecord(),
			techRecord_axles: [],
			techRecord_noOfAxles: null,
		} as any);

		if (isHGVorTRL) {
			this.technicalRecordService.updateEditingTechRecord({
				...this.techRecord(),
				techRecord_axles: [],
				techRecord_dimensions_axleSpacing: [],
				techRecord_noOfAxles: null,
			} as any);
		}
		this.axlesService.removeAllAxles(this.parent, vehicleType);
	}
}
