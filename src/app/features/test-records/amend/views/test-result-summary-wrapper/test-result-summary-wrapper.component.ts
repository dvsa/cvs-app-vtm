import { FeatureToggleService } from '@/src/app/services/feature-toggle-service/feature-toggle-service';
import { TestService } from '@/src/app/services/test/test.service';
import { toEditOrNotToEdit } from '@/src/app/store/test-records';
import { Component, computed, inject } from '@angular/core';
import { TestResultSummaryComponent } from '@features/test-records/amend/views/test-result-summary/test-result-summary.component';
import { TestRecordV2Component } from '@features/test-records/create/views/create-test-record-wrapper/create-test-record-v2/test-record-v2.component';
import { Modes } from '@models/modes.enum';
import { Store } from '@ngrx/store';

@Component({
	selector: 'app-test-result-summary-wrapper',
	template: `
    @if (useV2()) {
      <app-test-record-v2 [initialMode]="Modes.VIEW" />
    } @else {
      <app-test-result-summary />
    }
  `,
	imports: [TestRecordV2Component, TestResultSummaryComponent],
})
export class TestResultSummaryWrapperComponent {
	readonly store = inject(Store);
	readonly testService = inject(TestService);
	readonly featureToggleService = inject(FeatureToggleService);
	readonly testType = this.store.selectSignal(toEditOrNotToEdit);
	readonly useV2 = computed(() =>
		this.featureToggleService.shouldUseV2TestResults(this.testType()?.testTypes?.[0]?.testTypeId)
	);
	readonly Modes = Modes;
}
