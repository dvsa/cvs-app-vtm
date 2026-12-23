import { initialAppState } from '@/src/app/store';
import { selectFeatureFlags } from '@/src/app/store/feature-flags/feature-flags.selectors';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { FeatureToggleService } from '../feature-toggle-service';

describe('feature toggle service', () => {
	let service: FeatureToggleService;
	let store: MockStore;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [FeatureToggleService, provideMockStore({ initialState: initialAppState })],
		});

		store = TestBed.inject(MockStore);
		service = TestBed.inject(FeatureToggleService);
	});

	it('should create the user service', () => {
		expect(service).toBeTruthy();
	});

	describe('isFeatureEnabled', () => {
		it('should return false if there is no config', () => {
			store.overrideSelector(selectFeatureFlags, null);
			const result = service.isFeatureEnabled('testToggle');
			expect(result).toBeFalsy();
		});
		it('should return false if the key is not in the config', () => {
			store.overrideSelector(selectFeatureFlags, {
				randomKey: { enabled: false },
			});
			const result = service.isFeatureEnabled('testToggle');
			expect(result).toBeFalsy();
		});
		it('should return false if the key is in the config but is set to false', () => {
			store.overrideSelector(selectFeatureFlags, {
				randomKey: { enabled: false },
				testToggle: { enabled: false },
			});
			const result = service.isFeatureEnabled('testToggle');
			expect(result).toBeFalsy();
		});
		it('should return true if the key is in the config but is set to false so should be hidden', () => {
			store.overrideSelector(selectFeatureFlags, {
				randomKey: { enabled: false },
				testToggle: { enabled: true },
			});
			const result = service.isFeatureEnabled('testToggle');
			expect(result).toBeTruthy();
		});
	});

	describe('shouldUseV2TestResults', () => {
		it('should return false when no testTypeId is given', () => {
			store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
			expect(service.shouldUseV2TestResults(undefined)).toBe(false);
		});

		it('should return false when the TEST_RESULT_CREATE flag is disabled, even for an allow-listed test type', () => {
			store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: false } });
			expect(service.shouldUseV2TestResults('39')).toBe(false);
		});

		it('should return false for a test type that is not on the allow list', () => {
			store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
			expect(service.shouldUseV2TestResults('not-a-real-test-type-id')).toBe(false);
		});

		// '39', '201', '45' and '44' are the group 15/16 LEC test types newly added to the allow list.
		it.each(['39', '201', '45', '44'])(
			'should return true for group 15/16 LEC test type %s when the flag is enabled',
			(testTypeId) => {
				store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
				expect(service.shouldUseV2TestResults(testTypeId)).toBe(true);
			}
		);

		it.each(['142', '146', '175', '177'])(
			'should return true for specialist group 2 COIF test type %s when the flag is enabled',
			(testTypeId) => {
				store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
				expect(service.shouldUseV2TestResults(testTypeId)).toBe(true);
			}
		);

		it.each(['143', '144', '148', '150', '151', '176', '178', '179', '181', '182'])(
			'should return true for specialist group 3 COIF test type %s when the flag is enabled',
			(testTypeId) => {
				store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
				expect(service.shouldUseV2TestResults(testTypeId)).toBe(true);
			}
		);

		it('should return true for a test type from an already-supported group when the flag is enabled', () => {
			store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
			// '1' is in TEST_TYPES_GROUP1.
			expect(service.shouldUseV2TestResults('1')).toBe(true);
		});

		it('should return true for specialist group 4 test type 147 when the flag is enabled', () => {
			store.overrideSelector(selectFeatureFlags, { testresultcreate: { enabled: true } });
			expect(service.shouldUseV2TestResults('147')).toBe(true);
		});
	});
});
