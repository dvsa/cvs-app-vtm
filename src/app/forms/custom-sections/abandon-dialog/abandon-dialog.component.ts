import { Component, OnInit, input, output, viewChild } from '@angular/core';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { ReferenceDataResourceType } from '@models/reference-data.model';
import {
	TEST_TYPES_GROUP1_SPEC_TEST,
	TEST_TYPES_GROUP5_13,
	TEST_TYPES_GROUP5_SPEC_TEST,
	TEST_TYPES_MSVA,
} from '@models/testTypeId.enum';
import { ValidatorNames } from '@models/validators.enum';
import { FormNode, FormNodeEditTypes, FormNodeTypes } from '@services/dynamic-forms/dynamic-form.types';
import { SpecialRefData } from '@services/multi-options/multi-options.service';
import { TestRecordsService } from '@services/test-records/test-records.service';
import { cloneDeep, merge } from 'lodash-es';
import { BaseDialogComponent } from '../../../components/base-dialog/base-dialog.component';
import { ButtonGroupComponent } from '../../../components/button-group/button-group.component';
import { ButtonComponent } from '../../../components/button/button.component';
import { DynamicFormGroupComponent } from '../../components/dynamic-form-group/dynamic-form-group.component';

const ABANDON_FORM = (
	testTypeId: string,
	ReasonsForAbandoning: ReferenceDataResourceType | SpecialRefData
): FormNode => ({
	name: 'abandonSection',
	type: FormNodeTypes.GROUP,
	children: [
		{
			name: 'testTypes',
			label: 'Test Types',
			type: FormNodeTypes.ARRAY,
			children: [
				{
					name: '0', // it is important here that the name of the node for an ARRAY type should be an index value
					type: FormNodeTypes.GROUP,
					children: [
						{
							name: 'reasonForAbandoning',
							type: FormNodeTypes.CONTROL,
							label: 'Why was this test abandoned?',
							hint: 'Select all that apply.',
							editType: FormNodeEditTypes.CHECKBOXGROUP,
							delimited: { regex: '\\. (?<!\\..\\. )', separator: '. ' }, // the space is important here
							required: true,
							referenceData: ReasonsForAbandoning,
							validators: [{ name: ValidatorNames.Required }],
						},
						[...TEST_TYPES_GROUP1_SPEC_TEST, ...TEST_TYPES_GROUP5_SPEC_TEST].includes(testTypeId)
							? {
									name: 'additionalCommentsForAbandon',
									type: FormNodeTypes.CONTROL,
									label: 'Additional notes as to why this test was abandoned',
									editType: FormNodeEditTypes.TEXTAREA,
									validators: [
										{
											name: ValidatorNames.Required,
											args: { customErrorMessage: 'Enter additional notes as to why this test was abandoned' },
										},
										{ name: ValidatorNames.MaxLength, args: 500 },
									],
								}
							: {
									name: 'additionalCommentsForAbandon',
									type: FormNodeTypes.CONTROL,
									label: 'Additional notes as to why this test was abandoned (optional)',
									editType: FormNodeEditTypes.TEXTAREA,
									validators: [{ name: ValidatorNames.MaxLength, args: 500 }],
								},
					],
				},
			],
		},
	],
});

@Component({
	selector: 'app-abandon-dialog',
	templateUrl: './abandon-dialog.component.html',
	imports: [DynamicFormGroupComponent, ButtonGroupComponent, ButtonComponent],
})
export class AbandonDialogComponent extends BaseDialogComponent implements OnInit {
	readonly dynamicFormGroup = viewChild(DynamicFormGroupComponent);
	readonly testResult = input<TestResultSchema>();
	readonly newTestResult = output<TestResultSchema>();
	template?: FormNode;
	ngOnInit() {
		this.template = this.getTemplate();
	}

	getTemplate(): FormNode {
		const testTypeId = this.testResult()?.testTypes[0].testTypeId ?? '';

		if (TEST_TYPES_GROUP5_13.includes(testTypeId)) {
			return ABANDON_FORM(testTypeId, ReferenceDataResourceType.TirReasonsForAbandoning);
		}
		if (TEST_TYPES_MSVA.includes(testTypeId)) {
			return ABANDON_FORM(testTypeId, ReferenceDataResourceType.MsvaReasonsForAbandoning);
		}
		if (TestRecordsService.getTestTypeGroup(testTypeId)?.includes('Specialist')) {
			return ABANDON_FORM(testTypeId, ReferenceDataResourceType.SpecialistReasonsForAbandoning);
		}
		return ABANDON_FORM(testTypeId, SpecialRefData.ReasonsForAbandoning);
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	handleFormChange(event: any) {
		const latestTest = merge(cloneDeep(this.testResult()), event);
		if (latestTest && Object.keys(latestTest).length > 0) {
			this.newTestResult.emit(latestTest);
		}
	}
}
