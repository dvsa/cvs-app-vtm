import { ApprovalMediaDownloadComponent } from '@components/approval-media-download/approval-media-download.component';
import { AsyncValidatorNames } from '@models/async-validators.enum';
import { ValidatorNames } from '@models/validators.enum';
import {
	FormNode,
	FormNodeEditTypes,
	FormNodeTypes,
	FormNodeViewTypes,
	FormNodeWidth,
} from '@services/dynamic-forms/dynamic-form.types';

export const SpecialistTestSectionGroup3: FormNode = {
	name: 'testSection',
	label: 'Test',
	type: FormNodeTypes.GROUP,
	children: [
		{
			name: 'createdAt',
			label: 'Created',
			disabled: true,
			type: FormNodeTypes.CONTROL,
			viewType: FormNodeViewTypes.DATE,
			editType: FormNodeEditTypes.HIDDEN,
		},
		{
			name: 'testStartTimestamp',
			label: 'Test Date',
			value: '',
			disabled: true,
			type: FormNodeTypes.CONTROL,
			viewType: FormNodeViewTypes.DATE,
			editType: FormNodeEditTypes.HIDDEN,
		},
		{
			name: 'recalls',
			type: FormNodeTypes.GROUP,
			children: [
				{
					name: 'hasRecall',
					value: false,
					type: FormNodeTypes.CONTROL,
					viewType: FormNodeViewTypes.HIDDEN,
					editType: FormNodeEditTypes.HIDDEN,
				},
				{
					name: 'manufacturer',
					value: null,
					type: FormNodeTypes.CONTROL,
					viewType: FormNodeViewTypes.HIDDEN,
					editType: FormNodeEditTypes.HIDDEN,
				},
			],
		},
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
							name: 'testCode',
							label: 'Test Code',
							value: '',
							disabled: true,
							type: FormNodeTypes.CONTROL,
							width: FormNodeWidth.XS,
							editType: FormNodeEditTypes.HIDDEN,
						},
						{
							name: 'testResult',
							label: 'Result',
							viewType: FormNodeViewTypes.HIDDEN,
							editType: FormNodeEditTypes.RADIO,
							options: [
								{ value: 'pass', label: 'Pass' },
								{ value: 'fail', label: 'Fail' },
								{ value: 'prs', label: 'PRS' },
								{ value: 'abandoned', label: 'Abandoned' },
							],
							asyncValidators: [
								{ name: AsyncValidatorNames.ResultDependantOnCustomDefects },
								{
									name: AsyncValidatorNames.HideIfEqualsWithCondition,
									args: {
										sibling: 'certificateNumber',
										value: 'fail',
										conditions: { field: 'testTypeId', operator: 'equals', value: ['150', '151', '181', '182'] },
									},
								},
							],
							type: FormNodeTypes.CONTROL,
						},
						{
							name: 'testTypeName',
							label: 'Description',
							value: '',
							disabled: true,
							type: FormNodeTypes.CONTROL,
						},
						{
							name: 'certificateNumber',
							label: 'Certificate number',
							type: FormNodeTypes.CONTROL,
							editType: FormNodeEditTypes.TEXT,
							validators: [{ name: ValidatorNames.MaxLength, args: 20 }, { name: ValidatorNames.Alphanumeric }],
							viewType: FormNodeViewTypes.HIDDEN,
							width: FormNodeWidth.L,
							required: true,
							value: null,
						},
						{
							name: 'media',
							value: [],
							type: FormNodeTypes.CONTROL,
							viewType: FormNodeViewTypes.CUSTOM,
							editType: FormNodeEditTypes.HIDDEN,
							viewComponent: ApprovalMediaDownloadComponent,
						},
					],
				},
			],
		},
	],
};
