import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { FeatureConfig, FeatureConfigChanges, STORE_FEATURE_FLAGS_KEY } from './feature-flags.feature';

export const { fetchFeatureFlags, fetchFeatureFlagsSuccess, fetchFeatureFlagsFailure, updateFeatureFlags } =
	createActionGroup({
		source: STORE_FEATURE_FLAGS_KEY,
		events: {
			fetchFeatureFlags: emptyProps(),
			fetchFeatureFlagsSuccess: props<{ config: FeatureConfig }>(),
			fetchFeatureFlagsFailure: props<{ error: Error }>(),
			updateFeatureFlags: props<{ changes: FeatureConfigChanges }>(),
		},
	});
