import { ButtonGroupComponent } from '@/src/app/components/button-group/button-group.component';
import { ButtonComponent } from '@/src/app/components/button/button.component';
import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { RoleRequiredDirective } from '@/src/app/directives/app-role-required/app-role-required.directive';
import { GovukCheckboxGroupComponent } from '@/src/app/forms/components/govuk-checkbox-group/govuk-checkbox-group.component';
import { GovukFormGroupInputComponent } from '@/src/app/forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupTextareaComponent } from '@/src/app/forms/components/govuk-form-group-textarea/govuk-form-group-textarea.component';
import { CommonValidatorsService } from '@/src/app/forms/validators/common-validators.service';
import { Roles } from '@/src/app/models/roles.enum';
import { selectDefectCategoryFromRoute } from '@/src/app/store/defects';
import { Component, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { DefectTaxonomySaveService, itemPayload, resourceId } from '../defect-taxonomy-save.service';
import { DEFECT_VEHICLE_TYPE_OPTIONS } from '../defect-vehicle-types';

@Component({
	selector: 'app-defect-item-create',
	templateUrl: './defect-item-create.component.html',
	styleUrls: ['./defect-item-create.component.scss'],
	providers: [DefectTaxonomySaveService],
	imports: [
		FormsModule,
		ReactiveFormsModule,
		GovukFormGroupInputComponent,
		GovukFormGroupTextareaComponent,
		GovukCheckboxGroupComponent,
		ButtonComponent,
		ButtonGroupComponent,
		RoleRequiredDirective,
	],
})
export class DefectItemCreateComponent {
	fb = inject(FormBuilder);
	store = inject(Store);
	router = inject(Router);
	activatedRoute = inject(ActivatedRoute);
	defectCategory = this.store.selectSignal(selectDefectCategoryFromRoute);
	validators = inject(CommonValidatorsService);
	errorService = inject(GlobalErrorService);
	saveService = inject(DefectTaxonomySaveService);

	form = this.fb.group({
		itemNumber: this.fb.control<string | null>(null, [
			this.validators.required('Item number'),
			this.validators.maxLength(16, 'Item number'),
		]),
		itemDescription: this.fb.control<string | null>(null, [
			this.validators.required('English description'),
			this.validators.maxLength(4096, 'English description'),
		]),
		itemDescriptionWelsh: this.fb.control<string | null>(null, [
			this.validators.required('Welsh description'),
			this.validators.maxLength(4096, 'Welsh description'),
		]),
		forVehicleType: this.fb.nonNullable.control<string[]>([]),
	});

	roles = Roles;
	vehicleTypeOptions = DEFECT_VEHICLE_TYPE_OPTIONS;

	handleSubmit() {
		this.errorService.markAllAsTouched(this.form);

		const errors = this.errorService.extractGlobalErrors(this.form);
		if (errors.length > 0) {
			this.errorService.setErrors(errors);
			return;
		}

		const category = this.defectCategory();
		const categoryId = resourceId(category, 'categoryId');
		if (!category || !categoryId) {
			this.saveService.missing('The defect category ID is unavailable. Please reload and try again.');
			return;
		}
		const body = itemPayload(this.form.getRawValue());
		if (!body) {
			this.saveService.missing('Enter a valid item number and description.');
			return;
		}
		this.saveService.save(this.saveService.item(categoryId, body), () => {
			void this.router.navigate(['/reference-data/defects', category.imNumber], {
				queryParams: { categoryId, forVehicleType: category.forVehicleType.join(',') },
			});
		});
	}

	handleCancel() {
		this.router.navigate(['../..'], { relativeTo: this.activatedRoute, queryParamsHandling: 'preserve' });
	}
}
