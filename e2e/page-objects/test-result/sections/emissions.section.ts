import { Locator, Page } from '@playwright/test';
import { Input } from '../../../components/input.component';
import { Radios } from '../../../components/radios.component';
import { Section, SectionValues, fillFields } from '../../../components/section.component';

export class EmissionsSection extends Section {
	constructor(scope: Page | Locator) {
		super(scope, 'emissions', ['emissionsSection', 'deskBasedEmissionsSection']);
	}

	readonly fields = {
		emissionStandard: new Radios(this.content, 'emissionStandard'),
		smokeTestKLimitApplied: new Input(this.content, 'smokeTestKLimitApplied'),
		fuelType: new Radios(this.content, 'fuelType'),
		modificationCode: new Radios(this.content, 'code'),
		modificationDescription: new Radios(this.content, 'description'),
		modificationTypeUsed: new Input(this.content, 'modificationTypeUsed'),
		particulateTrapFitted: new Input(this.content, 'particulateTrapFitted'),
		particulateTrapSerialNumber: new Input(this.content, 'particulateTrapSerialNumber'),
	};

	async fill(values: Partial<SectionValues<typeof this.fields>>): Promise<void> {
		await this.open();
		await fillFields(this.fields, values);
	}
}
