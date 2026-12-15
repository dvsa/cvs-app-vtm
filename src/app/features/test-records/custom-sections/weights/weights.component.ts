import { TestService } from '@/src/app/services/test/test.service';
import { toEditOrNotToEdit } from '@/src/app/store/test-records';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { FormField } from '@angular/forms/signals';
import { DesignTrainWeightRequired } from '@dvsa/cvs-type-definitions/types/v1/enums/designTrainWeight.enum.js';
import { GovukFormGroupCheckboxComponent } from '@forms/components/govuk-form-group-checkbox/govuk-form-group-checkbox.component';
import { GovukFormGroupInputComponent } from '@forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { Modes } from '@models/modes.enum';
import { Store } from '@ngrx/store';
import { FormNodeWidth } from '@services/dynamic-forms/dynamic-form.types';

@Component({
	selector: 'app-test-weights',
	templateUrl: './weights.component.html',
	imports: [FormField, GovukFormGroupInputComponent, GovukFormGroupCheckboxComponent],
	styleUrls: ['./weights.component.scss'],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeightsComponent implements OnInit {
	store = inject(Store);
	testService = inject(TestService);

	form = this.testService.form;
	testResult = this.store.selectSignal(toEditOrNotToEdit);

	readonly trainWeightNotApplicable = computed(
		() => this.form.weights.designTrainWeightRequired().value() === DesignTrainWeightRequired.NOT_APPLICABLE
	);

	ngOnInit(): void {
		if (this.testService.mode() === Modes.EDIT) {
			this.testService.prepopulateWeights();
		}
	}

	setTrainWeightNotApplicable(notApplicable: unknown): void {
		if (typeof notApplicable !== 'boolean') return;

		const weights = this.form.weights;
		if (notApplicable) {
			weights.designTrainWeightRequired().value.set(DesignTrainWeightRequired.NOT_APPLICABLE);
			weights.designGrossTrainWeight().value.set(null);
		} else {
			weights.designTrainWeightRequired().value.set(null);
		}
	}

	protected readonly FormNodeWidth = FormNodeWidth;
	protected readonly NOT_APPLICABLE = DesignTrainWeightRequired.NOT_APPLICABLE;
}
