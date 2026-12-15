import { ButtonGroupComponent } from '@/src/app/components/button-group/button-group.component';
import { ButtonComponent } from '@/src/app/components/button/button.component';
import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { RoleRequiredDirective } from '@/src/app/directives/app-role-required/app-role-required.directive';
import { GovukCheckboxGroupComponent } from '@/src/app/forms/components/govuk-checkbox-group/govuk-checkbox-group.component';
import { GovukFormGroupCheckboxComponent } from '@/src/app/forms/components/govuk-form-group-checkbox/govuk-form-group-checkbox.component';
import { GovukFormGroupInputComponent } from '@/src/app/forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupSelectComponent } from '@/src/app/forms/components/govuk-form-group-select/govuk-form-group-select.component';
import { GovukFormGroupTextareaComponent } from '@/src/app/forms/components/govuk-form-group-textarea/govuk-form-group-textarea.component';
import { CommonValidatorsService } from '@/src/app/forms/validators/common-validators.service';
import { MultiOptions } from '@/src/app/models/options.model';
import { Roles } from '@/src/app/models/roles.enum';
import {
	selectDefectCategoryFromRoute,
	selectDefectDeficiencyFromRoute,
	selectDefectItemFromRoute,
} from '@/src/app/store/defects';
import { Component, effect, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { DefectTaxonomySaveService, deficiencyPayload, resourceId } from '../defect-taxonomy-save.service';
import { DEFECT_VEHICLE_TYPE_OPTIONS } from '../defect-vehicle-types';

@Component({
	selector: 'app-defect-deficiency-amend',
	templateUrl: './defect-deficiency-amend.component.html',
	styleUrls: ['./defect-deficiency-amend.component.scss'],
	providers: [DefectTaxonomySaveService],
	imports: [
		FormsModule,
		ReactiveFormsModule,
		GovukFormGroupInputComponent,
		GovukFormGroupTextareaComponent,
		GovukFormGroupSelectComponent,
		GovukFormGroupCheckboxComponent,
		GovukCheckboxGroupComponent,
		ButtonGroupComponent,
		ButtonComponent,
		RoleRequiredDirective,
	],
})
export class DefectDeficiencyAmendComponent {
	fb = inject(FormBuilder);
	store = inject(Store);
	router = inject(Router);
	activatedRoute = inject(ActivatedRoute);
	validators = inject(CommonValidatorsService);
	errorService = inject(GlobalErrorService);
	saveService = inject(DefectTaxonomySaveService);

	defectCategory = this.store.selectSignal(selectDefectCategoryFromRoute);
	defectItem = this.store.selectSignal(selectDefectItemFromRoute);
	defectDeficiency = this.store.selectSignal(selectDefectDeficiencyFromRoute);

	form = this.fb.group({
		ref: this.fb.control<string>('', [
			this.validators.required('Reference'),
			this.validators.maxLength(16, 'Reference'),
		]),
		deficiencyId: this.fb.control<string | null>(null),
		deficiencySubId: this.fb.control<string | null>(null),
		deficiencyText: this.fb.control<string | null>(null, [
			this.validators.required('English description'),
			this.validators.maxLength(4096, 'English description'),
		]),
		deficiencyTextWelsh: this.fb.control<string | null>(null, [
			this.validators.required('Welsh description'),
			this.validators.maxLength(4096, 'Welsh description'),
		]),
		deficiencyCategory: this.fb.control<string | null>(null, [this.validators.required('Category')]),
		stdForProhibition: this.fb.control<boolean>(false),
		forVehicleType: this.fb.nonNullable.control<string[]>([]),
	});

	deficiencyCategoryOptions: MultiOptions = [
		{ label: 'Minor', value: 'minor' },
		{ label: 'Major', value: 'major' },
		{ label: 'Dangerous', value: 'dangerous' },
		{ label: 'Advisory', value: 'advisory' },
	];

	roles = Roles;
	vehicleTypeOptions = DEFECT_VEHICLE_TYPE_OPTIONS;

	constructor() {
		effect(() => {
			const deficiency = this.defectDeficiency();
			if (!deficiency) return;
			this.form.patchValue({
				...deficiency,
				forVehicleType:
					typeof deficiency.forVehicleType === 'string' ? [deficiency.forVehicleType] : deficiency.forVehicleType,
			});
		});
	}

	handleSubmit() {
		this.errorService.markAllAsTouched(this.form);

		const errors = this.errorService.extractGlobalErrors(this.form);
		if (errors.length > 0) {
			this.errorService.setErrors(errors);
			return;
		}

		const category = this.defectCategory();
		const item = this.defectItem();
		const categoryId = resourceId(category, 'categoryId');
		const itemId = resourceId(item, 'itemId');
		const id = resourceId(this.defectDeficiency(), 'deficiencyResourceId');
		if (!category || !item || item.itemNumber === undefined || !categoryId || !itemId || !id) {
			this.saveService.missing(
				'The defect category, item or deficiency ID is unavailable. Please reload and try again.'
			);
			return;
		}
		const body = deficiencyPayload(this.form.getRawValue());
		if (!body) {
			this.saveService.missing('Complete the required deficiency fields.');
			return;
		}
		this.saveService.save(this.saveService.deficiency(categoryId, itemId, body, id), () => {
			void this.router.navigate(['/reference-data/defects', category.imNumber, item.itemNumber], {
				queryParams: { categoryId, itemId, forVehicleType: category.forVehicleType.join(',') },
			});
		});
	}

	handleCancel() {
		this.router.navigate(['../..'], { relativeTo: this.activatedRoute, queryParamsHandling: 'preserve' });
	}
}
