import { Component } from '@angular/core';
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
	let store: MockStore;
	const featureToggleService = { isFeatureEnabled: vi.fn() };

	beforeEach(async () => {
		featureToggleService.isFeatureEnabled.mockReturnValue(true);
		await TestBed.configureTestingModule({
			imports: [TestResultSummaryWrapperComponent],
			providers: [
				provideMockStore({ initialState: initialAppState }),
				{ provide: FeatureToggleService, useValue: featureToggleService },
			],
		})
			.overrideComponent(TestResultSummaryWrapperComponent, {
				set: { imports: [TestRecordV2StubComponent, TestResultSummaryStubComponent] },
			})
			.compileComponents();
		store = TestBed.inject(MockStore);
	});

	it.each(['39', '201', '44', '45'])('renders the V2 view for group 15/16 test type %s', (testTypeId) => {
		store.overrideSelector(toEditOrNotToEdit, { testTypes: [{ testTypeId }] } as TestResultSchema);
		const fixture = TestBed.createComponent(TestResultSummaryWrapperComponent);

		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('app-test-record-v2')).toBeTruthy();
		expect(fixture.nativeElement.querySelector('app-test-result-summary')).toBeNull();
		expect(TestBed.inject(TestService).mode()).toBe(Modes.VIEW);
		expect(TestBed.inject(TestService).initialMode()).toBe(Modes.VIEW);
	});

	it.each([
		{ testTypeId: '39', enabled: false },
		{ testTypeId: '1', enabled: true },
	])('retains the V1 view for test type $testTypeId when enabled=$enabled', ({ testTypeId, enabled }) => {
		featureToggleService.isFeatureEnabled.mockReturnValue(enabled);
		store.overrideSelector(toEditOrNotToEdit, { testTypes: [{ testTypeId }] } as TestResultSchema);
		const fixture = TestBed.createComponent(TestResultSummaryWrapperComponent);

		fixture.detectChanges();

		expect(fixture.nativeElement.querySelector('app-test-record-v2')).toBeNull();
		expect(fixture.nativeElement.querySelector('app-test-result-summary')).toBeTruthy();
		expect(featureToggleService.isFeatureEnabled).toHaveBeenCalledWith('testresultamend');
	});
});
