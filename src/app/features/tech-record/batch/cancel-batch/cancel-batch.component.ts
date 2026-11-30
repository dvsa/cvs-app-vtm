import { ButtonGroupComponent } from '@/src/app/components/button-group/button-group.component';
import { ButtonComponent } from '@/src/app/components/button/button.component';
import { RootRoutes } from '@/src/app/models/routes.enum';
import { cancelBatch } from '@/src/app/store/batch/batch.actions';
import { selectBatchModeDescriptor } from '@/src/app/store/batch/batch.selectors';
import { Location } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';

@Component({
	selector: 'app-cancel-batch',
	templateUrl: './cancel-batch.component.html',
	styleUrls: ['./cancel-batch.component.scss'],
	imports: [ButtonComponent, ButtonGroupComponent],
})
export class CancelBatchComponent {
	readonly store = inject(Store);
	readonly router = inject(Router);
	readonly location = inject(Location);
	readonly modeDescriptor = this.store.selectSignal(selectBatchModeDescriptor);
	readonly pageTitle = computed(() => `Are you sure you want to cancel this ${this.modeDescriptor()}?`);
	readonly title = inject(Title);

	constructor() {
		effect(() => this.title.setTitle(`${this.pageTitle()} - Vehicle Testing Management`));
	}

	handleBack(): void {
		this.location.back();
	}

	handleCancelBatch(): void {
		this.store.dispatch(cancelBatch());
		this.router.navigate([RootRoutes.ROOT]);
	}
}
