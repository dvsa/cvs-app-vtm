import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TestResultSchema } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { Modes } from '@models/modes.enum';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { FeatureToggleService } from '@services/feature-toggle-service/feature-toggle-service';
import { TestService } from '@services/test/test.service';
import { initialAppState } from '@store/index';
import { toEditOrNotToEdit } from '@store/test-records';
import { TestResultSummaryWrapperComponent } from '../test-result-summary-wrapper.component';

@Component({ selector: 'app-test-record-v2', template: '' })
class TestRecordV2StubComponent {}

@Component({ selector: 'app-test-result-summary', template: '' })
class TestResultSummaryStubComponent {}

describe('TestResultSummaryWrapperComponent', () => {
	const featureToggleService = { isFeatureEnabled: vi.fn<(feature: string) => boolean>() };
	const testService = { mode: signal(Modes.EDIT), initialMode: signal(Modes.EDIT) };
	let store: MockStore;

	beforeEach(async () => {
		featureToggleService.isFeatureEnabled.mockReset();
		testService.mode.set(Modes.EDIT);
		testService.initialMode.set(Modes.EDIT);
		await TestBed.configureTestingModule({
			imports: [TestResultSummaryWrapperComponent],
			providers: [
				provideMockStore({ initialState: initialAppState }),
				{ provide: FeatureToggleService, useValue: featureToggleService },
				{ provide: TestService, useValue: testService },
			],
		})
			.overrideComponent(TestResultSummaryWrapperComponent, {
				set: { imports: [TestRecordV2StubComponent, TestResultSummaryStubComponent] },
			})
			.compileComponents();
		store = TestBed.inject(MockStore);
	});

	afterEach(() => store.resetSelectors());

	it.each([
		[true, '147', true],
		[false, '147', false],
		[true, 'not-a-real-test-type-id', false],
		[true, undefined, false],
	])('selects the summary for amend enabled=%s and test type=%s', (enabled, testTypeId, useV2) => {
		featureToggleService.isFeatureEnabled.mockReturnValue(enabled);
		store.overrideSelector(
			toEditOrNotToEdit,
			testTypeId ? ({ testTypes: [{ testTypeId }] } as TestResultSchema) : undefined
		);
		store.refreshState();
		const fixture = TestBed.createComponent(TestResultSummaryWrapperComponent);

		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('app-test-record-v2') !== null).toBe(useV2);
		expect(fixture.nativeElement.querySelector('app-test-result-summary') !== null).toBe(!useV2);
		expect(featureToggleService.isFeatureEnabled).toHaveBeenCalledWith('testresultamend');
		expect(testService.mode()).toBe(Modes.VIEW);
		expect(testService.initialMode()).toBe(Modes.VIEW);
	});
});
