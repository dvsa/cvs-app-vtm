import { ButtonGroupComponent } from '@/src/app/components/button-group/button-group.component';
import { ButtonComponent } from '@/src/app/components/button/button.component';
import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { GovukFormGroupRadioComponent } from '@/src/app/forms/components/govuk-form-group-radio/govuk-form-group-radio.component';
import { CommonValidatorsService } from '@/src/app/forms/validators/common-validators.service';
import { MultiOptions } from '@/src/app/models/options.model';
import { BatchRoutes, RootRoutes } from '@/src/app/models/routes.enum';
import { updateBatch } from '@/src/app/store/batch/batch.actions';
import { BatchMode } from '@/src/app/store/batch/batch.models';
import { selectBatchMode } from '@/src/app/store/batch/batch.selectors';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';

@Component({
	selector: 'app-select-batch-mode',
	templateUrl: './select-batch-mode.component.html',
	imports: [ReactiveFormsModule, GovukFormGroupRadioComponent, ButtonComponent, ButtonGroupComponent],
})
export class SelectBatchModeComponent {
	readonly store = inject(Store);
	readonly router = inject(Router);
	readonly errorService = inject(GlobalErrorService);
	readonly validators = inject(CommonValidatorsService);
	readonly fb = inject(FormBuilder);
	readonly savedMode = this.store.selectSignal(selectBatchMode);
	readonly options: MultiOptions = [
		{ label: 'Create new records', value: BatchMode.CREATE },
		{ label: 'Update existing records', value: BatchMode.UPDATE },
	];
	readonly form = this.fb.group({
		mode: this.fb.control<BatchMode | null>(this.savedMode(), [
			this.validators.required(() => ({
				error: 'Select whether to create or update records',
				anchorLink: 'mode-create-radio',
			})),
		]),
	});

	handleContinue(): void {
		this.form.markAllAsTouched();
		const errors = this.errorService.extractGlobalErrors(this.form);
		if (errors.length) {
			this.errorService.setErrors(errors);
			return;
		}

		const mode = this.form.controls.mode.value;
		if (!mode) return;

		this.store.dispatch(updateBatch({ changes: { mode } }));
		this.router.navigate([RootRoutes.BATCH, BatchRoutes.ENTER_BATCH_DETAILS]);
	}

	handleCancel(): void {
		this.router.navigate([RootRoutes.BATCH, BatchRoutes.CANCEL_BATCH]);
	}
}
