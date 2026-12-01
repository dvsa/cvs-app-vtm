import {
	FormNode,
	FormNodeEditTypes,
	FormNodeTypes,
	FormNodeViewTypes,
} from '@services/dynamic-forms/dynamic-form.types';

export const DeskBasedEmissionsHiddenSection: FormNode = {
	name: 'requiredSection',
	type: FormNodeTypes.GROUP,
	children: [
		{
			name: 'testTypes',
			type: FormNodeTypes.ARRAY,
			children: [
				{
					name: '0',
					type: FormNodeTypes.GROUP,
					children: [
						'emissionStandard',
						'fuelType',
						'smokeTestKLimitApplied',
						'modType',
						'modificationTypeUsed',
						'particulateTrapFitted',
						'particulateTrapSerialNumber',
					].map((name) => ({
						name,
						type: FormNodeTypes.CONTROL,
						editType: FormNodeEditTypes.HIDDEN,
						viewType: FormNodeViewTypes.HIDDEN,
					})),
				},
			],
		},
	],
};
