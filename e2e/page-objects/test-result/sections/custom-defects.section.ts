import { Locator, Page } from '@playwright/test';
import { Button } from '../../../components/button.component';
import { Input } from '../../../components/input.component';
import { Section, SectionRows, SectionValues, fillFields } from '../../../components/section.component';
import { Textarea } from '../../../components/textarea.component';

export class CustomDefectsSection extends Section {
	constructor(scope: Page | Locator) {
		super(scope, 'customDefects');
	}

	readonly addCustomDefectButton = new Button(this.content, 'add-custom-defect');
	readonly defectRows = this.content.locator('app-custom-defect');
	readonly removeDefectButtons = this.content.getByRole('button', { name: 'Remove defect', exact: true });
	readonly fields = {
		customDefects: new SectionRows((index) => this.defectFields(index)),
	};

	defectFields(index: number) {
		const row = this.defectRows.nth(index);
		return {
			referenceNumber: new Input(row, 'referenceNumber'),
			defectName: new Input(row, 'defectName'),
			defectNotes: new Textarea(row, 'defectNotes'),
		};
	}

	async fill(values: Partial<SectionValues<typeof this.fields>>): Promise<void> {
		await this.open();
		await fillFields(this.fields, values);
	}
}
