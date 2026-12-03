import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { ModTypeCode } from '@dvsa/cvs-type-definitions/types/enums/modTypeCode.enum.js';
import { ModTypeDescription } from '@dvsa/cvs-type-definitions/types/enums/modTypeDescription.enum.js';
import { EmissionStandards } from '@dvsa/cvs-type-definitions/types/v1/enums/emissionStandard.enum.js';
import { FuelType } from '@dvsa/cvs-type-definitions/types/v1/enums/fuelType.enum.js';
import { ModTypeSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { GovukFormGroupInputComponent } from '@forms/components/govuk-form-group-input/govuk-form-group-input.component';
import { GovukFormGroupRadioComponent } from '@forms/components/govuk-form-group-radio/govuk-form-group-radio.component';
import { getOptionsFromEnum } from '@forms/utils/enum-map';
import { Store } from '@ngrx/store';
import { MultiOptionsService } from '@services/multi-options/multi-options.service';
import { TestTypeService } from '@services/test-type/test-type.service';
import { TestService } from '@services/test/test.service';
import { testResultInEdit } from '@store/test-records';

@Component({
	selector: 'app-emissions',
	templateUrl: './emissions.component.html',
	styleUrls: ['./emissions.component.scss'],
	imports: [FormField, GovukFormGroupRadioComponent, GovukFormGroupInputComponent],
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmissionsComponent implements OnInit {
	store = inject(Store);
	testService = inject(TestService);
	testTypeService = inject(TestTypeService);
	optionsService = inject(MultiOptionsService);

	form = this.testService.form;
	testResult = this.store.selectSignal(testResultInEdit);
	emissionsStandard = getOptionsFromEnum(EmissionStandards);
	fuelType = getOptionsFromEnum(FuelType);
	modTypeDescription = getOptionsFromEnum(ModTypeDescription);
	modTypeCode = getOptionsFromEnum(ModTypeCode);

	/**
	 * `modType` is typed as `ModTypeSchema | null` on the form model, so Signal Forms can't statically expose its
	 * `code`/`description` sub-fields (a nullable object type doesn't satisfy `Record<string, any>`). The runtime
	 * value is always a (possibly empty) `ModTypeSchema` object though, so this cast safely unlocks the nested field.
	 */
	get modTypeCodeField(): FieldTree<string | null> {
		return (this.form.testTypes[0].modType as unknown as FieldTree<ModTypeSchema>).code;
	}

	/**
	 * Same rationale as {@link modTypeCodeField}: casts the nullable `modType` field to expose its `description`
	 * sub-field, which Signal Forms can't statically type because of the `| null` on the form model.
	 */
	get modTypeDescriptionField(): FieldTree<string | null> {
		return (this.form.testTypes[0].modType as unknown as FieldTree<ModTypeSchema>).description;
	}

	ngOnInit(): void {
		throw new Error('Method not implemented.');
	}
}
