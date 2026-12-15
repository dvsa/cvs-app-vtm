import { DefectGETRequiredStandards } from '@dvsa/cvs-type-definitions/types/required-standards/defects/get';
import {
	clearRequiredStandards,
	getRequiredStandards,
	getRequiredStandardsFailure,
	getRequiredStandardsSuccess,
} from '../required-standards.actions';
import {
	RequiredStandardState,
	initialRequiredStandardsState,
	requiredStandardsReducer,
} from '../required-standards.reducer';

describe('Required Standards Reducer', () => {
	const expectedRequiredStandards = {
		basic: [],
		normal: [],
		euVehicleCategories: ['m1'],
	};

	describe('unknown action', () => {
		it('should return the default state', () => {
			const action = {
				type: 'Unknown',
			};
			const state = requiredStandardsReducer(initialRequiredStandardsState, action);

			expect(state).toBe(initialRequiredStandardsState);
		});
	});

	describe('requiredStandards actions', () => {
		it('clears loaded manuals and loading when invalidated', () => {
			const loaded = requiredStandardsReducer(
				initialRequiredStandardsState,
				getRequiredStandardsSuccess({ requiredStandards: expectedRequiredStandards as DefectGETRequiredStandards })
			);
			const pending = requiredStandardsReducer(loaded, getRequiredStandards({ euVehicleCategory: 'm1' }));
			expect(requiredStandardsReducer(pending, clearRequiredStandards())).toEqual(initialRequiredStandardsState);
		});

		it('should set loading to true', () => {
			const newState: RequiredStandardState = { ...initialRequiredStandardsState, loading: true };
			const action = getRequiredStandards({ euVehicleCategory: 'm1' });
			const state = requiredStandardsReducer(initialRequiredStandardsState, action);

			expect(state).toEqual(newState);
			expect(state).not.toBe(newState);
		});

		describe('getRequiredStandardsSuccess', () => {
			it('should set all test result records', () => {
				const newState: RequiredStandardState = {
					...initialRequiredStandardsState,
					ids: ['m1'],
					entities: {
						m1: expectedRequiredStandards as DefectGETRequiredStandards,
					},
				};
				const action = getRequiredStandardsSuccess({
					requiredStandards: expectedRequiredStandards as unknown as DefectGETRequiredStandards,
				});
				const state = requiredStandardsReducer(initialRequiredStandardsState, action);

				expect(state).toEqual(newState);
				expect(state).not.toBe(newState);
			});

			describe('getRequiredStandardsFailure', () => {
				it('should set error state', () => {
					const newState = { ...initialRequiredStandardsState, loading: false };
					const action = getRequiredStandardsFailure({ error: 'unit testing error message' });
					const state = requiredStandardsReducer({ ...initialRequiredStandardsState, loading: true }, action);

					expect(state).toEqual(newState);
					expect(state).not.toBe(newState);
				});
			});
		});
	});
});
