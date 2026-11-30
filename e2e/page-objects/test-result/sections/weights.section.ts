import type { Locator, Page } from '@playwright/test';
import { Input } from '../../../components/input.component';
import { Section, type SectionValues, fillFields } from '../../../components/section.component';

export class WeightsSection extends Section {
	constructor(scope: Page | Locator) {
		super(scope, 'weights');
	}

	readonly fields = {
		designGrossVehicleWeight: new Input(this.content, 'designGrossVehicleWeight'),
		designGrossTrainWeight: new Input(this.content, 'designGrossTrainWeight'),
		designGrossAxleWeight: new Input(this.content, 'designGrossAxleWeight'),
	};

	async fill(values: Partial<SectionValues<typeof this.fields>>): Promise<void> {
		await this.open();
		await fillFields(this.fields, values);
	}
}
