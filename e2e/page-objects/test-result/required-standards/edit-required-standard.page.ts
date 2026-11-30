import type { SpecialistCustomDefectsSchemaPut } from '@dvsa/cvs-type-definitions/types/v1/test-result';
import { expect } from '@playwright/test';
import { Button } from '../../../components/button.component';
import { Checkbox } from '../../../components/checkbox.component';
import { Textarea } from '../../../components/textarea.component';
import { BasePage } from '../../base.page';

export class EditRequiredStandardPage extends BasePage {
	readonly heading = this.page.getByRole('heading', { name: 'Required Standard Details', exact: true });
	readonly notes = new Textarea(this.page, 'additionalNotes');
	readonly rectified = new Checkbox(this.page, 'prs');
	readonly confirmButton = new Button(this.page, 'confirm-requierdStandard');
	readonly removeButton = new Button(this.page, 'remove-requiredStandard');

	async fill(standard: SpecialistCustomDefectsSchemaPut): Promise<void> {
		await expect(this.heading).toBeVisible();
		await this.notes.fill(standard.additionalNotes ?? '');
		await this.rectified.fill(standard.prs ?? false);
	}
}
