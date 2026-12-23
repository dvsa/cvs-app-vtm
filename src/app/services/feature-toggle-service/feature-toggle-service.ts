import { Service, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { get } from 'lodash-es';
import { TEST_TYPES_SIGNAL_FORMS } from '../../models/testTypeId.enum';
import { selectFeatureFlags } from '../../store/feature-flags/feature-flags.selectors';

@Service()
export class FeatureToggleService {
	store = inject(Store);
	featureFlags = this.store.selectSignal(selectFeatureFlags);

	isFeatureEnabled(...keys: string[]) {
		const featureFlags = this.featureFlags();
		if (!featureFlags) return false;
		return keys?.some((key) => get(featureFlags, key)?.enabled);
	}

	shouldUseV2TestResults(testTypeId?: string): boolean {
		if (!testTypeId) return false;
		return this.isFeatureEnabled(FeatureFlags.TEST_RESULT_CREATE) && TEST_TYPES_SIGNAL_FORMS.includes(testTypeId);
	}
}

export enum FeatureFlags {
	BETAS = 'betas',
	TEST_RESULT_CREATE = 'testresultcreate',
	TEST_RESULT_AMEND = 'testresultamend',
	ADAS_IMAGES_ON_DEFECTS = 'adas-images-on-defects',
}
