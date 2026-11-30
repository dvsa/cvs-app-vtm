import { GlobalErrorService } from '@/src/app/core/components/global-error/global-error.service';
import { BatchRoutes, RootRoutes } from '@/src/app/models/routes.enum';
import { initialAppState } from '@/src/app/store';
import { cancelBatch, updateBatch, upsertBatchVehicles } from '@/src/app/store/batch/batch.actions';
import { BatchMode } from '@/src/app/store/batch/batch.models';
import { batchReducer } from '@/src/app/store/batch/batch.reducer';
import { selectBatchMode } from '@/src/app/store/batch/batch.selectors';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, provideRouter } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { batchModeGuard, batchTitleResolver } from '../../batch.routes';
import { SelectBatchModeComponent } from '../select-batch-mode.component';

describe('Selecting a batch mode', () => {
	let fixture: ComponentFixture<SelectBatchModeComponent>;
	let component: SelectBatchModeComponent;
	let store: MockStore;
	let router: Router;

	beforeEach(async () => {
		await TestBed.configureTestingModule({
			imports: [SelectBatchModeComponent],
			providers: [provideMockStore({ initialState: initialAppState }), provideRouter([])],
		}).compileComponents();
		store = TestBed.inject(MockStore);
		router = TestBed.inject(Router);
		fixture = TestBed.createComponent(SelectBatchModeComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
		vi.spyOn(router, 'navigate').mockResolvedValue(true);
		vi.spyOn(store, 'dispatch');
	});

	it('requires a selection before continuing', () => {
		const errors = vi.spyOn(TestBed.inject(GlobalErrorService), 'setErrors');
		component.handleContinue();
		expect(errors).toHaveBeenCalledWith([
			{
				error: 'Select whether to create or update records',
				anchorLink: 'mode-create-radio',
			},
		]);
		expect(router.navigate).not.toHaveBeenCalled();
	});

	it.each([BatchMode.CREATE, BatchMode.UPDATE])(
		'persists the %s radio selection and continues to batch details',
		(mode) => {
			const radio = fixture.nativeElement.querySelector(`#mode-${mode}-radio`) as HTMLInputElement;
			radio.click();
			component.handleContinue();
			expect(store.dispatch).toHaveBeenCalledWith(updateBatch({ changes: { mode } }));
			expect(router.navigate).toHaveBeenCalledWith([RootRoutes.BATCH, BatchRoutes.ENTER_BATCH_DETAILS]);
		}
	);

	it('restores the saved mode when returning, and uses the existing cancellation journey', () => {
		store.overrideSelector(selectBatchMode, BatchMode.UPDATE);
		store.refreshState();
		const returning = TestBed.createComponent(SelectBatchModeComponent).componentInstance;
		expect(returning.form.controls.mode.value).toBe(BatchMode.UPDATE);
		returning.handleCancel();
		expect(store.dispatch).not.toHaveBeenCalled();
		expect(router.navigate).toHaveBeenCalledWith([RootRoutes.BATCH, BatchRoutes.CANCEL_BATCH]);
	});

	it('retains the mode through batch edits and vehicle updates, and clears it on cancellation', () => {
		let state = batchReducer(undefined, updateBatch({ changes: { mode: BatchMode.CREATE } }));
		state = batchReducer(state, updateBatch({ changes: { batchSize: 2 } }));
		state = batchReducer(state, upsertBatchVehicles({ vehicles: [{ id: 0, vin: 'ABC123' }] }));
		expect(state.mode).toBe(BatchMode.CREATE);
		expect(batchReducer(state, cancelBatch()).mode).toBeNull();
	});

	it('redirects deep links without a mode to the selection page', () => {
		const result = TestBed.runInInjectionContext(() =>
			batchModeGuard(new ActivatedRouteSnapshot(), router.routerState.snapshot)
		);
		expect(result.toString()).toBe('/batch/select-mode');
		store.overrideSelector(selectBatchMode, BatchMode.UPDATE);
		store.refreshState();
		expect(
			TestBed.runInInjectionContext(() => batchModeGuard(new ActivatedRouteSnapshot(), router.routerState.snapshot))
		).toBe(true);
	});

	it.each([
		[BatchMode.CREATE, 'Enter details for this batch', 'Enter details for this batch creation'],
		[BatchMode.UPDATE, 'Batch summary', 'Batch amendment summary'],
		[BatchMode.UPDATE, 'Tyre search for this batch', 'Tyre search for this batch amendment'],
	])('resolves mode-specific route titles for %s', (mode, title, expected) => {
		store.overrideSelector(selectBatchMode, mode);
		store.refreshState();
		const route = new ActivatedRouteSnapshot();
		route.data = { title };
		expect(TestBed.runInInjectionContext(() => batchTitleResolver(route, router.routerState.snapshot))).toBe(expected);
	});
});
